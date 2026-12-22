import { InjectionToken } from '@angular/core';
import type { EvaluationContext } from '@jdevel/switchyard-common';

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
  /**
   * How long the app's first render may wait for flags, in milliseconds, so it doesn't
   * show defaults and then change. Unset, the app renders at once and flags follow.
   * The wait ends early if the SDK key is refused, and on the server.
   */
  readonly waitForFlagsMs?: number;
  /**
   * When rendering a request on the server, how long to wait for flags before rendering
   * with defaults, in milliseconds: 1000 unless set. 0 renders with defaults without
   * asking. The browser starts from the flags the server rendered with, so the page
   * doesn't change as it hydrates. Prerendered pages, and anything else rendered without
   * a request (Angular's `REQUEST` token), use defaults: a build never calls the API.
   */
  readonly serverTimeoutMs?: number;
  /**
   * Where the server reaches the API, when that differs from the browser, such as an
   * internal address. Defaults to `baseUrl`, which must then be absolute: a server has
   * no page to resolve a path against.
   */
  readonly serverBaseUrl?: string;
}

/** The app's `SwitchyardConfig`, as `provideSwitchyard()` registered it. */
export const SWITCHYARD_CONFIG = new InjectionToken<SwitchyardConfig>('SWITCHYARD_CONFIG');
