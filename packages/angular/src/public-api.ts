/*
 * The public API of @switchyard/angular. Everything an app imports comes from here.
 */
export { SWITCHYARD_CONFIG, type SwitchyardConfig, provideSwitchyard } from './lib/config';

// Types an app writes against, so it needn't depend on @switchyard/common itself.
export type { EvaluationContext, FlagValue } from '@switchyard/common';
