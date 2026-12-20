import {
  type EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { SDK_KEY_PATTERN, SDK_KEY_PREFIX } from '@switchyard/common';
import { SWITCHYARD_CONFIG, type SwitchyardConfig } from './config';
import { Switchyard } from './switchyard';

/**
 * Connects the app to Switchyard. Add it to the application's providers:
 *
 * ```ts
 * bootstrapApplication(App, {
 *   providers: [provideSwitchyard({ sdkKey: 'sysdk_…', baseUrl: 'https://flags.example.com' })],
 * });
 * ```
 *
 * It connects as the app starts. It throws at once for a value that is not an SDK key, such as an admin password or an
 * empty environment variable, rather than failing later on every request.
 */
export function provideSwitchyard(config: SwitchyardConfig): EnvironmentProviders {
  if (!SDK_KEY_PATTERN.test(config.sdkKey)) {
    throw new Error(
      `provideSwitchyard() needs an SDK key, which starts with "${SDK_KEY_PREFIX}_". Copy one from the Environments page of the Switchyard admin.`,
    );
  }
  return makeEnvironmentProviders([
    { provide: SWITCHYARD_CONFIG, useValue: config },
    Switchyard,
    // Connect as the app starts, rather than when a component first asks for a flag.
    provideEnvironmentInitializer(() => {
      inject(Switchyard);
    }),
  ]);
}
