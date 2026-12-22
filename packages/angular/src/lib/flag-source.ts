import { InjectionToken, NgZone, inject } from '@angular/core';
import { SDK_STREAM_PATH } from '@jdevel/switchyard-common';
import { SWITCHYARD_CONFIG } from './config';
import { FlagStream, type FlagStreamHandlers } from './flag-stream';
import { SWITCHYARD_FETCH, SWITCHYARD_TIMERS } from './tokens';

/**
 * Where `Switchyard` gets flags from: the API's stream in an app, an in-memory set in
 * tests (`provideSwitchyardTesting()`). `connect` starts it and returns what stops it.
 */
export interface FlagSource {
  connect(handlers: FlagStreamHandlers): () => void;
}

export const SWITCHYARD_SOURCE = new InjectionToken<FlagSource>('SWITCHYARD_SOURCE');

/** The API's stream for the configured SDK key. Call in an injection context. */
export function streamSource(): FlagSource {
  const config = inject(SWITCHYARD_CONFIG);
  const fetch = inject(SWITCHYARD_FETCH);
  const timers = inject(SWITCHYARD_TIMERS);
  const zone = inject(NgZone);
  const base = (config.baseUrl ?? '').replace(/\/+$/, '');
  return {
    connect: (handlers) => {
      const stream = new FlagStream(
        { url: `${base}${SDK_STREAM_PATH}`, sdkKey: config.sdkKey, fetch, timers },
        handlers,
      );
      // Outside Angular's zone, a stream that never ends doesn't keep the app from settling.
      zone.runOutsideAngular(() => {
        void stream.start();
      });
      return () => stream.stop();
    },
  };
}
