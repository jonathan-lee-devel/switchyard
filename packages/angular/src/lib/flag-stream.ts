import {
  type FlagConfigDto,
  type FlagRemovedDto,
  type FlagSnapshotDto,
  FlagStreamEvent,
  SDK_STREAM_HEARTBEAT_MS,
} from '@jdevel/switchyard-common';
import { isFlagConfig, isFlagRemoval, isFlagSnapshot } from './payloads';
import { SseParser } from './sse-parser';

/**
 * Where the connection stands:
 * - `connecting`: opening the stream, before its first snapshot.
 * - `live`: the stream is open and flags are current.
 * - `reconnecting`: the stream failed or ended; flags keep their last values while it
 *   tries again.
 * - `unauthorized`: the API refused the SDK key (revoked, or its environment or project
 *   deleted). The SDK stops trying; flags keep their last values.
 * - `stopped`: the SDK does not connect, as on the server, or its app was destroyed.
 */
export type SwitchyardStatus = 'connecting' | 'live' | 'reconnecting' | 'unauthorized' | 'stopped';

/** What the stream tells its owner. */
export interface FlagStreamHandlers {
  snapshot(snapshot: FlagSnapshotDto): void;
  flag(config: FlagConfigDto): void;
  removed(removal: FlagRemovedDto): void;
  status(status: SwitchyardStatus): void;
}

/** The timer functions the stream uses, so tests can drive time. */
export interface Timers {
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(handle: number): void;
}

export interface FlagStreamOptions {
  /** The stream's URL: the API's origin and `SDK_STREAM_PATH`. */
  readonly url: string;
  readonly sdkKey: string;
  readonly fetch: typeof globalThis.fetch;
  readonly timers?: Timers;
  /** 0 (inclusive) to 1 (exclusive), for backoff jitter. */
  readonly random?: () => number;
  /** How long the stream may be silent before it counts as dead. */
  readonly idleTimeoutMs?: number;
  /** The first wait before reconnecting; it doubles with each failure in a row. */
  readonly initialBackoffMs?: number;
  readonly maxBackoffMs?: number;
}

/** More than two heartbeats: a stream this quiet has died without closing. */
export const IDLE_TIMEOUT_MS = SDK_STREAM_HEARTBEAT_MS * 2 + 10_000;
export const INITIAL_BACKOFF_MS = 1_000;
export const MAX_BACKOFF_MS = 30_000;

/** The browser's timers. */
export const BROWSER_TIMERS: Timers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle),
};

/**
 * The SDK's connection to `SDK_STREAM_PATH`, read with `fetch` because `EventSource`
 * cannot send the SDK key in a header. It reconnects with jittered, doubling backoff
 * after a failure, a closed stream or a silent one, and receives a fresh snapshot each
 * time. It stops for good when the key is refused (401 or 403), and waits out a 429's
 * `Retry-After`.
 */
export class FlagStream {
  private readonly timers: Timers;
  private readonly random: () => number;
  private readonly idleTimeoutMs: number;
  private readonly initialBackoffMs: number;
  private readonly maxBackoffMs: number;

  private stopped = false;
  private failures = 0;
  private controller: AbortController | null = null;
  private wait: { handle: number; resolve: () => void } | null = null;
  private status: SwitchyardStatus | null = null;

  constructor(
    private readonly options: FlagStreamOptions,
    private readonly handlers: FlagStreamHandlers,
  ) {
    this.timers = options.timers ?? BROWSER_TIMERS;
    this.random = options.random ?? Math.random;
    this.idleTimeoutMs = options.idleTimeoutMs ?? IDLE_TIMEOUT_MS;
    this.initialBackoffMs = options.initialBackoffMs ?? INITIAL_BACKOFF_MS;
    this.maxBackoffMs = options.maxBackoffMs ?? MAX_BACKOFF_MS;
  }

  /** Connects, and keeps connecting until stopped or refused. Resolves when it gives up. */
  async start(): Promise<void> {
    this.setStatus('connecting');
    while (!this.stopped) {
      const outcome = await this.connectOnce();
      if (this.stopped) {
        return;
      }
      if (outcome.kind === 'refused') {
        this.stopped = true;
        this.setStatus('unauthorized');
        return;
      }
      this.setStatus('reconnecting');
      this.failures += 1;
      await this.sleep(outcome.retryAfterMs ?? this.backoff());
    }
  }

  /** Closes the stream and stops reconnecting. */
  stop(): void {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    this.controller?.abort();
    if (this.wait) {
      this.timers.clearTimeout(this.wait.handle);
      this.wait.resolve();
      this.wait = null;
    }
    this.setStatus('stopped');
  }

  /** One connection, from request to the stream's end. */
  private async connectOnce(): Promise<
    { kind: 'refused' } | { kind: 'retry'; retryAfterMs?: number }
  > {
    const controller = new AbortController();
    this.controller = controller;
    let response: Response;
    try {
      response = await this.options.fetch(this.options.url, {
        headers: {
          Authorization: `Bearer ${this.options.sdkKey}`,
          Accept: 'text/event-stream',
        },
        // The key is the only credential; never send the page's cookies along.
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch {
      return { kind: 'retry' };
    }
    if (response.status === 401 || response.status === 403) {
      return { kind: 'refused' };
    }
    if (response.status === 429) {
      const retryAfterMs = retryAfter(response.headers.get('Retry-After'));
      return retryAfterMs === undefined ? { kind: 'retry' } : { kind: 'retry', retryAfterMs };
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => undefined);
      return { kind: 'retry' };
    }
    await this.read(response.body, controller);
    return { kind: 'retry' };
  }

  /** Reads the stream until it ends, fails or goes quiet for too long. */
  private async read(body: ReadableStream<Uint8Array>, controller: AbortController): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser((event) => this.dispatch(event.event, event.data));
    let idle: number | null = null;
    const watch = () => {
      if (idle !== null) {
        this.timers.clearTimeout(idle);
      }
      idle = this.timers.setTimeout(() => controller.abort(), this.idleTimeoutMs);
    };
    watch();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        watch();
        parser.feed(decoder.decode(value, { stream: true }));
      }
    } catch {
      // Aborted, or the connection dropped: either way, reconnect.
    } finally {
      if (idle !== null) {
        this.timers.clearTimeout(idle);
      }
      reader.cancel().catch(() => undefined);
    }
  }

  private dispatch(event: string, data: string): void {
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      return;
    }
    if (event === FlagStreamEvent.Snapshot && isFlagSnapshot(payload)) {
      this.failures = 0;
      this.handlers.snapshot(payload);
      this.setStatus('live');
    } else if (event === FlagStreamEvent.Flag && isFlagConfig(payload)) {
      this.handlers.flag(payload);
    } else if (event === FlagStreamEvent.FlagRemoved && isFlagRemoval(payload)) {
      this.handlers.removed(payload);
    }
    // Anything else is malformed, or an event a later API adds that is not for this SDK.
  }

  /** The wait before the next attempt: doubling per failure, capped, with jitter. */
  private backoff(): number {
    const base = Math.min(this.maxBackoffMs, this.initialBackoffMs * 2 ** (this.failures - 1));
    return Math.round(base / 2 + (this.random() * base) / 2);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const handle = this.timers.setTimeout(() => {
        this.wait = null;
        resolve();
      }, ms);
      this.wait = { handle, resolve };
    });
  }

  private setStatus(status: SwitchyardStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.handlers.status(status);
    }
  }
}

/** A `Retry-After` header in milliseconds: seconds or an HTTP date. */
export function retryAfter(header: string | null, now = Date.now()): number | undefined {
  if (!header) {
    return undefined;
  }
  const seconds = Number(header);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1_000);
  }
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}
