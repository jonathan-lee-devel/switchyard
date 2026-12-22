/*
 * The public API of @jdevel/switchyard-angular-client-sdk. Everything an app imports
 * comes from here.
 */
export { SWITCHYARD_CONFIG, type SwitchyardConfig } from './lib/config';
export type { SwitchyardStatus } from './lib/flag-stream';
export { provideSwitchyard } from './lib/provide-switchyard';
export { Switchyard } from './lib/switchyard';
export {
  SwitchyardTestingController,
  type TestFlags,
  provideSwitchyardTesting,
} from './lib/testing';
export type {
  BooleanFlagKey,
  FlagKey,
  SwitchyardFlags,
  VariantFlagKey,
  VariantValue,
} from './lib/typed-flags';

// Types an app writes against, so it needn't depend on @jdevel/switchyard-common itself.
export type {
  Evaluation,
  EvaluationContext,
  EvaluationReason,
  FlagConfigDto,
  FlagValue,
} from '@jdevel/switchyard-common';
