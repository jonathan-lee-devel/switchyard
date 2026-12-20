import { InjectionToken } from '@angular/core';
import { BROWSER_TIMERS, type Timers } from './flag-stream';

/** The `fetch` the SDK reads the stream with. */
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
