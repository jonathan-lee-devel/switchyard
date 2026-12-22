import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  PendingTasks,
  REQUEST,
  type Signal,
  TransferState,
  computed,
  inject,
  isDevMode,
  makeStateKey,
  signal,
} from '@angular/core';
import {
  type Evaluation,
  type EvaluationContext,
  type FlagConfigDto,
  type FlagSnapshotDto,
  FlagType,
  evaluate,
  nextChangeAt,
} from '@jdevel/switchyard-common';
import { SWITCHYARD_CONFIG } from './config';
import { SWITCHYARD_SOURCE } from './flag-source';
import { FlagStore } from './flag-store';
import type { SwitchyardStatus } from './flag-stream';
import { isAbsoluteUrl, serverFlags } from './server-flags';
import { SWITCHYARD_CLOCK, SWITCHYARD_FETCH, SWITCHYARD_TIMERS } from './tokens';
import type { BooleanFlagKey, FlagKey, VariantFlagKey, VariantValue } from './typed-flags';

/** The longest wait `setTimeout` takes (about 24.8 days); later changes wait in steps. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** How long a server render waits for flags unless `serverTimeoutMs` says otherwise. */
export const SERVER_TIMEOUT_MS = 1_000;

/** The flags a server rendered with, which the browser starts from. */
export const SERVER_FLAGS = makeStateKey<FlagSnapshotDto>('switchyard.flags');

/**
 * Feature flags as signals. Inject it anywhere in an app that calls
 * `provideSwitchyard()`:
 *
 * ```ts
 * readonly sy = inject(Switchyard);
 * readonly newCheckout = this.sy.flag('new-checkout-flow'); // Signal<boolean>
 * readonly cta = this.sy.variant('cta-copy', 'control'); // Signal<string>
 * ```
 *
 * In the browser it reads the SDK key's environment from the API's stream, so each
 * signal changes the moment a flag does, and works out the value for the current user
 * (`identify()`) itself. Until the first snapshot arrives, and for a flag the
 * environment does not have, signals hold their default. A server render fetches the
 * flags once instead, and the browser starts from them.
 */
@Injectable()
export class Switchyard {
  private readonly config = inject(SWITCHYARD_CONFIG);
  private readonly timers = inject(SWITCHYARD_TIMERS);
  private readonly clock = inject(SWITCHYARD_CLOCK);
  private readonly store = new FlagStore();
  private readonly connection = signal<SwitchyardStatus>('stopped');
  private readonly user = signal<EvaluationContext>(this.config.context ?? {});
  /** The time flags are evaluated at. It moves when a scheduled change is due. */
  private readonly now = signal(this.clock());
  private readonly flags = new Map<string, Signal<boolean>>();
  private readonly variants = new Map<string, Signal<string | undefined>>();
  private readonly evaluations = new Map<string, Signal<Evaluation | null>>();
  private readonly warned = new Set<string>();
  private tick: number | null = null;
  private settle: ((loaded: boolean) => void) | null = null;
  private readonly settled = new Promise<boolean>((resolve) => {
    this.settle = resolve;
  });

  /** Where the connection stands. */
  readonly status = this.connection.asReadonly();
  /** Whether flags have loaded. Until then every signal holds its default. */
  readonly ready = this.store.ready;
  /** Who flags are evaluated for. */
  readonly context = this.user.asReadonly();

  constructor() {
    const platform = inject(PLATFORM_ID);
    const transfer = inject(TransferState);
    if (platform === 'server') {
      this.renderOnServer(transfer);
      return;
    }
    if (platform !== 'browser') {
      this.finish(false);
      return;
    }
    // Start from the flags the server rendered with, so hydration finds what it expects.
    const rendered = transfer.get(SERVER_FLAGS, null);
    if (rendered) {
      transfer.remove(SERVER_FLAGS);
      this.store.applySnapshot(rendered);
      this.schedule();
      this.finish(true);
    }
    const disconnect = inject(SWITCHYARD_SOURCE).connect({
      snapshot: (snapshot) => {
        this.store.applySnapshot(snapshot);
        this.schedule();
        this.finish(true);
      },
      flag: (config) => {
        this.store.applyFlag(config);
        this.schedule();
      },
      removed: ({ key }) => {
        this.store.remove(key);
        this.schedule();
      },
      status: (status) => {
        this.connection.set(status);
        if (status === 'unauthorized' || status === 'stopped') {
          this.finish(false);
        }
      },
    });
    inject(DestroyRef).onDestroy(() => {
      disconnect();
      this.cancelTick();
      this.finish(false);
    });
  }

  /**
   * On the server: fetches the flags to render a request with, holding the render until
   * they arrive or the timeout passes, and passes them on to the browser. Work without a
   * request (`ng build` extracting routes, prerendering) renders defaults with no
   * network, so a build never depends on the API.
   */
  private renderOnServer(transfer: TransferState): void {
    const timeoutMs = this.config.serverTimeoutMs ?? SERVER_TIMEOUT_MS;
    const baseUrl = this.config.serverBaseUrl ?? this.config.baseUrl ?? '';
    if (timeoutMs <= 0 || !inject(REQUEST, { optional: true })) {
      this.finish(false);
      return;
    }
    if (!isAbsoluteUrl(baseUrl)) {
      if (isDevMode()) {
        this.warn(
          'Switchyard: the server renders with default flags, as it has no absolute URL for the API. Set serverBaseUrl (or an absolute baseUrl) in provideSwitchyard().',
        );
      }
      this.finish(false);
      return;
    }
    const done = inject(PendingTasks).add();
    void serverFlags({
      baseUrl,
      sdkKey: this.config.sdkKey,
      fetch: inject(SWITCHYARD_FETCH),
      timers: this.timers,
      now: this.clock(),
      timeoutMs,
    })
      .then((snapshot) => {
        if (snapshot) {
          this.store.applySnapshot(snapshot);
          this.now.set(this.clock());
          transfer.set(SERVER_FLAGS, snapshot);
        }
        this.finish(snapshot !== null);
        return snapshot;
      })
      .finally(done);
  }

  /**
   * A boolean flag for the current user: true or false, updated live. `defaultValue`
   * (false unless given) stands in before flags load, and for a flag the environment
   * does not have or that is not a boolean flag.
   */
  flag(key: BooleanFlagKey, defaultValue = false): Signal<boolean> {
    return memo(this.flags, `${key}:${defaultValue}`, () =>
      computed(() => {
        const value = this.evaluate(key, FlagType.Boolean)?.value;
        return typeof value === 'boolean' ? value : defaultValue;
      }),
    );
  }

  /**
   * A variant flag's value for the current user, such as the A/B test arm they are in,
   * updated live. `defaultValue` stands in before flags load, and for a flag the
   * environment does not have or that is not a variant flag; without one, that is
   * `undefined`.
   */
  variant<K extends VariantFlagKey>(key: K): Signal<VariantValue<K> | undefined>;
  variant<K extends VariantFlagKey>(key: K, defaultValue: VariantValue<K>): Signal<VariantValue<K>>;
  variant(key: string, defaultValue?: string): Signal<string | undefined> {
    return memo(this.variants, JSON.stringify([key, defaultValue ?? null]), () =>
      computed(() => {
        const value = this.evaluate(key, FlagType.Variants)?.value;
        return typeof value === 'string' ? value : defaultValue;
      }),
    );
  }

  /**
   * What a flag serves the current user and why, such as `{ value: true, reason: {
   * kind: 'rollout', included: true } }`, or null while the environment does not have
   * it. For debugging and analytics.
   */
  evaluation(key: FlagKey): Signal<Evaluation | null> {
    return memo(this.evaluations, key, () => computed(() => this.evaluate(key)));
  }

  /**
   * Changes who flags are evaluated for, such as after sign-in. Every signal follows at
   * once; nothing is sent to the API, which never sees user attributes.
   */
  identify(context: EvaluationContext): void {
    this.user.set(context);
  }

  /**
   * Resolves once flags have loaded (true), or once they won't: the SDK key was refused,
   * the app was destroyed, it runs on the server, or `timeoutMs` passed first (false).
   * Signals hold their defaults in every false case, so an app can carry on either way.
   */
  async whenReady(timeoutMs?: number): Promise<boolean> {
    if (timeoutMs === undefined) {
      return this.settled;
    }
    let timer: number | null = null;
    const timeout = new Promise<boolean>((resolve) => {
      timer = this.timers.setTimeout(() => resolve(false), timeoutMs);
    });
    try {
      return await Promise.race([this.settled, timeout]);
    } finally {
      if (timer !== null) {
        this.timers.clearTimeout(timer);
      }
    }
  }

  private evaluate(key: string, expected?: FlagType): Evaluation | null {
    const config = this.store.flags().get(key);
    if (isDevMode()) {
      this.check(key, config, expected);
    }
    return config ? evaluate(config, this.user(), this.now()) : null;
  }

  /** In development, says once per mistake when a flag is missing or asked for wrongly. */
  private check(key: string, config: FlagConfigDto | undefined, expected?: FlagType): void {
    if (!this.store.ready() || !expected) {
      return;
    }
    const call = expected === FlagType.Boolean ? 'flag' : 'variant';
    const other = expected === FlagType.Boolean ? 'variant' : 'flag';
    if (!config) {
      this.warn(
        `Switchyard: the environment has no flag "${key}", so ${call}("${key}") serves its default. Check the key, or add the flag to this environment.`,
      );
    } else if (config.type !== expected) {
      this.warn(
        `Switchyard: "${key}" is a ${config.type === FlagType.Boolean ? 'boolean' : 'variant'} flag, so ${call}("${key}") serves its default. Read it with ${other}("${key}").`,
      );
    }
  }

  private warn(message: string): void {
    if (!this.warned.has(message)) {
      this.warned.add(message);
      console.warn(message);
    }
  }

  private finish(loaded: boolean): void {
    this.settle?.(loaded);
    this.settle = null;
  }

  /**
   * Moves `now` to the present and sets a timer for the next scheduled change, a
   * rollout step or an A/B test start, so signals follow it with no word from the API.
   */
  private schedule(): void {
    this.cancelTick();
    const now = this.clock();
    this.now.set(now);
    let next = Number.POSITIVE_INFINITY;
    for (const config of this.store.flags().values()) {
      const at = nextChangeAt(config, now);
      if (at !== null && at < next) {
        next = at;
      }
    }
    if (next === Number.POSITIVE_INFINITY) {
      return;
    }
    const wait = Math.min(Math.max(0, next - now), MAX_TIMER_MS);
    this.tick = this.timers.setTimeout(() => {
      this.tick = null;
      this.schedule();
    }, wait);
  }

  private cancelTick(): void {
    if (this.tick !== null) {
      this.timers.clearTimeout(this.tick);
      this.tick = null;
    }
  }
}

/** One signal per question asked, however many components ask it. */
function memo<T>(cache: Map<string, Signal<T>>, key: string, create: () => Signal<T>): Signal<T> {
  let found = cache.get(key);
  if (!found) {
    found = create();
    cache.set(key, found);
  }
  return found;
}
