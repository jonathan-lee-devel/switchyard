import type { FlagConfigDto, FlagSnapshotDto } from '@jdevel/switchyard-common';
import type { Timers } from '../lib/flag-stream';

/**
 * Timers that move only when a test calls `advance()`, running what falls due in order.
 * `now` is the time in epoch milliseconds, for a clock to read.
 */
export class FakeTimers implements Timers {
  private nextId = 1;
  private pending: { id: number; at: number; callback: () => void }[] = [];

  constructor(public now = Date.parse('2026-12-20T12:00:00.000Z')) {}

  setTimeout(callback: () => void, ms: number): number {
    const id = this.nextId++;
    this.pending.push({ id, at: this.now + ms, callback });
    return id;
  }

  clearTimeout(handle: number): void {
    this.pending = this.pending.filter((timer) => timer.id !== handle);
  }

  /** How many timers are set. */
  get count(): number {
    return this.pending.length;
  }

  advance(ms: number): void {
    const until = this.now + ms;
    for (;;) {
      const due = this.pending
        .filter((timer) => timer.at <= until)
        .toSorted((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) {
        break;
      }
      this.pending = this.pending.filter((timer) => timer !== due);
      this.now = due.at;
      due.callback();
    }
    this.now = until;
  }
}

/** A stream response a test writes events to. */
export class FakeStream {
  private controller!: ReadableStreamDefaultController<Uint8Array>;
  private readonly encoder = new TextEncoder();
  readonly body = new ReadableStream<Uint8Array>({
    start: (controller) => {
      this.controller = controller;
    },
  });
  closed = false;

  /** Sends one event, its data as JSON unless already text. */
  send(event: string, data: unknown): void {
    this.write(
      `event: ${event}\ndata: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`,
    );
  }

  write(text: string): void {
    this.controller.enqueue(this.encoder.encode(text));
  }

  /** The server ends the stream. */
  close(): void {
    this.closed = true;
    this.controller.close();
  }

  /** The connection drops, or the client aborts it. */
  fail(): void {
    if (!this.closed) {
      this.closed = true;
      this.controller.error(new DOMException('The connection was closed.', 'AbortError'));
    }
  }
}

export interface FakeRequest {
  readonly url: string;
  readonly init: RequestInit;
}

type Answer =
  | { kind: 'json'; body: unknown; status: number }
  | { kind: 'stream'; stream: FakeStream }
  | { kind: 'status'; status: number; headers?: Record<string, string> }
  | { kind: 'network-error' };

/**
 * A stand-in for the API's stream endpoint. Each request takes the next queued answer,
 * or waits for one, and an aborted request fails its stream as `fetch` would.
 */
export class FakeServer {
  readonly requests: FakeRequest[] = [];
  private readonly answers: Answer[] = [];
  private waiting: ((answer: Answer) => void)[] = [];

  readonly fetch: typeof globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    this.requests.push({ url, init });
    const answer = await this.next();
    if (answer.kind === 'network-error') {
      throw new TypeError('Failed to fetch');
    }
    if (answer.kind === 'json') {
      return new Response(JSON.stringify(answer.body), {
        status: answer.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (answer.kind === 'status') {
      return new Response(null, { status: answer.status, headers: answer.headers });
    }
    init.signal?.addEventListener('abort', () => answer.stream.fail());
    return new Response(answer.stream.body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  };

  /** Answers the next request with a stream, and returns it to write to. */
  stream(): FakeStream {
    const stream = new FakeStream();
    this.answer({ kind: 'stream', stream });
    return stream;
  }

  /** Answers the next request with a JSON body. */
  json(body: unknown, status = 200): void {
    this.answer({ kind: 'json', body, status });
  }

  /** How many requests wait for an answer. */
  get pending(): number {
    return this.waiting.length;
  }

  status(status: number, headers?: Record<string, string>): void {
    this.answer({ kind: 'status', status, headers });
  }

  networkError(): void {
    this.answer({ kind: 'network-error' });
  }

  private answer(answer: Answer): void {
    const waiter = this.waiting.shift();
    if (waiter) {
      waiter(answer);
    } else {
      this.answers.push(answer);
    }
  }

  private next(): Promise<Answer> {
    const queued = this.answers.shift();
    return queued ? Promise.resolve(queued) : new Promise((resolve) => this.waiting.push(resolve));
  }
}

/** Lets pending promises and stream reads run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise<void>((resolve) => {
      globalThis.setTimeout(resolve, 0);
    });
  }
}

/** A boolean flag's config, on for everyone unless told otherwise. */
export function flagConfig(key: string, fields: Partial<FlagConfigDto> = {}): FlagConfigDto {
  return {
    key,
    type: 'boolean',
    values: [false, true],
    enabled: true,
    killed: false,
    strategy: { kind: 'everyone', serve: true },
    updatedAt: '2026-12-20T11:00:00.000Z',
    ...fields,
  };
}

export function snapshot(...flags: FlagConfigDto[]): FlagSnapshotDto {
  return { project: 'web', environment: 'production', flags };
}
