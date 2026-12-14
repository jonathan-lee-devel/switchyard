import { InjectionToken } from '@angular/core';

/** The current time in epoch milliseconds. Tests provide a fixed one. */
export type Clock = () => number;

export const CLOCK = new InjectionToken<Clock>('Clock', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});
