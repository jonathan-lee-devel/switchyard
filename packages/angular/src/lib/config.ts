import { type EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import { type EvaluationContext, SDK_KEY_PATTERN, SDK_KEY_PREFIX } from '@switchyard/common';

/** How an app connects to Switchyard, given to `provideSwitchyard()`. */
export interface SwitchyardConfig {
  /**
   * The SDK key of the environment to read, `sysdk_…`, from the admin's Environments
   * page. SDK keys are public: they ship inside the app and only read flags.
   */
  readonly sdkKey: string;
  /**
   * Where the Switchyard API is, such as `https://flags.example.com`. Defaults to the
   * app's own origin, for an API served behind the same host.
   */
  readonly baseUrl?: string;
  /**
   * Who flags are evaluated for until the app says otherwise, such as
   * `{ userId: '42', plan: 'pro' }`.
   */
  readonly context?: EvaluationContext;
}

/** The app's `SwitchyardConfig`, as `provideSwitchyard()` registered it. */
export const SWITCHYARD_CONFIG = new InjectionToken<SwitchyardConfig>('SWITCHYARD_CONFIG');

/**
 * Connects the app to Switchyard. Add it to the application's providers:
 *
 * ```ts
 * bootstrapApplication(App, {
 *   providers: [provideSwitchyard({ sdkKey: 'sysdk_…', baseUrl: 'https://flags.example.com' })],
 * });
 * ```
 *
 * It throws at once for a value that is not an SDK key, such as an admin password or an
 * empty environment variable, rather than failing later on every request.
 */
export function provideSwitchyard(config: SwitchyardConfig): EnvironmentProviders {
  if (!SDK_KEY_PATTERN.test(config.sdkKey)) {
    throw new Error(
      `provideSwitchyard() needs an SDK key, which starts with "${SDK_KEY_PREFIX}_". Copy one from the Environments page of the Switchyard admin.`,
    );
  }
  return makeEnvironmentProviders([{ provide: SWITCHYARD_CONFIG, useValue: config }]);
}
