import {
  DestroyRef,
  Injectable,
  InjectionToken,
  NgZone,
  PLATFORM_ID,
  type Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  type Evaluation,
  type EvaluationContext,
  SDK_STREAM_PATH,
  evaluate,
  nextChangeAt,
} from '@switchyard/common';
import { SWITCHYARD_CONFIG } from './config';
import { FlagStore } from './flag-store';
import { BROWSER_TIMERS, FlagStream, type SwitchyardStatus, type Timers } from './flag-stream';

/** The `fetch` the SDK reads the stream with. Tests provide a fake. */
export const SWITCHYARD_FETCH = new InjectionToken<typeof globalThis.fetch>('SWITCHYARD_FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => globalThis.fetch(input, init),
});

/** The SDK's timers: reconnect backoff, the idle watchdog and scheduled flag changes. */
export const SWITCHYARD_TIMERS = new InjectionToken<Timers>('SWITCHYARD_TIMERS', {
  providedIn: 'root',
  factory: () => BROWSER_TIMERS,
});

/** The current time in epoch milliseconds, for rollout steps and A/B test starts. */
export const SWITCHYARD_CLOCK = new InjectionToken<() => number>('SWITCHYARD_CLOCK', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});

/** The longest wait `setTimeout` takes (about 24.8 days); later changes wait in steps. */
const MAX_TIMER_MS = 2 ** 31 - 1;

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
 * environment does not have, signals hold their default.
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
  private tick: number | null = null;

  /** Where the connection stands. */
  readonly status = this.connection.asReadonly();
  /** Whether flags have loaded. Until then every signal holds its default. */
  readonly ready = this.store.ready;
  /** Who flags are evaluated for. */
  readonly context = this.user.asReadonly();

  constructor() {
    // On the server there is no stream to keep open: signals hold their defaults.
    if (inject(PLATFORM_ID) !== 'browser') {
      return;
    }
    const base = (this.config.baseUrl ?? '').replace(/\/+$/, '');
    const stream = new FlagStream(
      {
        url: `${base}${SDK_STREAM_PATH}`,
        sdkKey: this.config.sdkKey,
        fetch: inject(SWITCHYARD_FETCH),
        timers: this.timers,
      },
      {
        snapshot: (snapshot) => {
          this.store.applySnapshot(snapshot);
          this.schedule();
        },
        flag: (config) => {
          this.store.applyFlag(config);
          this.schedule();
        },
        removed: ({ key }) => {
          this.store.remove(key);
          this.schedule();
        },
        status: (status) => this.connection.set(status),
      },
    );
    // Outside Angular's zone, a stream that never ends doesn't keep the app from settling.
    inject(NgZone).runOutsideAngular(() => {
      void stream.start();
    });
    inject(DestroyRef).onDestroy(() => {
      stream.stop();
      this.cancelTick();
    });
  }

  /**
   * A boolean flag for the current user: true or false, updated live. `defaultValue`
   * (false unless given) stands in before flags load, and for a flag the environment
   * does not have or that is not a boolean flag.
   */
  flag(key: string, defaultValue = false): Signal<boolean> {
    return memo(this.flags, `${key}:${defaultValue}`, () =>
      computed(() => {
        const value = this.evaluate(key)?.value;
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
  variant(key: string): Signal<string | undefined>;
  variant(key: string, defaultValue: string): Signal<string>;
  variant(key: string, defaultValue?: string): Signal<string | undefined> {
    return memo(this.variants, JSON.stringify([key, defaultValue ?? null]), () =>
      computed(() => {
        const value = this.evaluate(key)?.value;
        return typeof value === 'string' ? value : defaultValue;
      }),
    );
  }

  /**
   * What a flag serves the current user and why, such as `{ value: true, reason: {
   * kind: 'rollout', included: true } }`, or null while the environment does not have
   * it. For debugging and analytics.
   */
  evaluation(key: string): Signal<Evaluation | null> {
    return memo(this.evaluations, key, () => computed(() => this.evaluate(key)));
  }

  /**
   * Changes who flags are evaluated for, such as after sign-in. Every signal follows at
   * once; nothing is sent to the API, which never sees user attributes.
   */
  identify(context: EvaluationContext): void {
    this.user.set(context);
  }

  private evaluate(key: string): Evaluation | null {
    const config = this.store.flags().get(key);
    return config ? evaluate(config, this.user(), this.now()) : null;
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
