import type { FlagStrategyDto, FlagValue } from '@jdevel/switchyard-common';

/** Every value a strategy can hand out. */
export function servedValues(strategy: FlagStrategyDto): FlagValue[] {
  switch (strategy.kind) {
    case 'everyone':
    case 'rollout':
      return [strategy.serve];
    case 'ab-test':
      return strategy.variants.map((variant) => variant.value);
    default:
      // Targeting, the one kind left.
      return [...strategy.rules.map((rule) => rule.serve), strategy.fallthrough];
  }
}

/**
 * Why `strategy` cannot run on a flag with `values`, or null when it can. The request
 * schema checks a strategy's shape; this checks it against the flag.
 */
export function strategyProblem(
  strategy: FlagStrategyDto,
  values: readonly FlagValue[],
): string | null {
  const unknown = servedValues(strategy).find((value) => !values.includes(value));
  if (unknown !== undefined) {
    return `The flag has no value ${JSON.stringify(unknown)}.`;
  }
  if (strategy.kind === 'ab-test') {
    const variants = strategy.variants.map((variant) => variant.value);
    if (new Set(variants).size !== variants.length) {
      return 'Each variant of an A/B test needs a different value.';
    }
  }
  return null;
}
