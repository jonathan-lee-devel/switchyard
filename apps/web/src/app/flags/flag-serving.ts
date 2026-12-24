import {
  type FlagDto,
  type FlagEnvironmentStateDto,
  type FlagStrategyKind,
  type FlagValue,
  type RolloutProgress,
  TargetingOperator,
  offValue,
  onValue,
  rolloutProgress,
} from '@jdevel/switchyard-common';
import type { MeterSegment } from '../ui/meter';
import { timeUntil } from './time';

/** A text colour from the design tokens, as its `text-*` class names it. */
export type Tone = 'ink' | 'muted' | 'link' | 'go' | 'stop';

/** What a flag is doing in an environment, for filtering and display. */
export type ServingKind = 'killed' | 'off' | FlagStrategyKind;

/** What a flag serves in one environment, phrased for the flags list. */
export interface ServingSummary {
  readonly kind: ServingKind;
  readonly label: string;
  readonly tone: Tone;
  /** A short note beside the label, such as `50% in 2d`. */
  readonly detail: string;
  /** A bar under the label, or null to show `note` instead. */
  readonly segments: readonly MeterSegment[] | null;
  /** A line under the label when there is no bar, such as the attributes rules use. */
  readonly note?: string;
  /** What users get, as a phrase such as `true for 25% of users`. */
  readonly sentence: string;
}

/** A variant's fill, and the text colour that reads on it. */
export interface VariantColor {
  readonly fill: string;
  readonly text: string;
}

/** Variant colours in order: control first. They repeat past the fifth variant. */
const VARIANT_COLORS: readonly VariantColor[] = [
  { fill: 'var(--color-cobalt)', text: '#fff' },
  { fill: 'var(--color-coral)', text: 'var(--color-paper)' },
  { fill: 'var(--color-amber)', text: 'var(--color-paper)' },
  { fill: 'var(--color-go)', text: 'var(--color-paper)' },
  { fill: 'var(--color-violet)', text: '#fff' },
];

export function variantColor(index: number): VariantColor {
  return VARIANT_COLORS[index % VARIANT_COLORS.length];
}

/** User attributes the admin suggests for targeting rules and bucketing. */
export const USER_ATTRIBUTES: readonly string[] = ['userId', 'email', 'plan', 'country', 'segment'];

export const OPERATOR_LABELS: Readonly<Record<TargetingOperator, string>> = {
  [TargetingOperator.IsOneOf]: 'is one of',
  [TargetingOperator.IsNotOneOf]: 'is not one of',
  [TargetingOperator.StartsWith]: 'starts with',
  [TargetingOperator.EndsWith]: 'ends with',
  [TargetingOperator.Contains]: 'contains',
};

/** Names for each strategy, as the row buttons and dialogs say them. */
export const STRATEGY_LABELS: Readonly<Record<FlagStrategyKind, string>> = {
  everyone: 'On for everyone',
  rollout: 'Rollout',
  'ab-test': 'A/B test',
  targeting: 'Targeting',
};

/** A flag's state in an environment; one it has no state for yet reads as off. */
export function environmentState(flag: FlagDto, environment: string): FlagEnvironmentStateDto {
  return (
    flag.environments[environment] ?? {
      enabled: false,
      killedAt: null,
      strategy: { kind: 'everyone', serve: onValue(flag) },
    }
  );
}

/** `flag` without its state in the environment `key`. */
export function withoutEnvironment(flag: FlagDto, key: string): FlagDto {
  return {
    ...flag,
    environments: Object.fromEntries(
      Object.entries(flag.environments).filter(([environment]) => environment !== key),
    ),
  };
}

/**
 * `flags` with the environment `key` taken out of `only`, or of every flag when `only`
 * is left out, dropping the flags then in no environment, as the API deletes them.
 */
export function removeEnvironment(
  flags: readonly FlagDto[],
  key: string,
  only?: string,
): FlagDto[] {
  return flags
    .map((flag) => (only === undefined || flag.key === only ? withoutEnvironment(flag, key) : flag))
    .filter((flag) => Object.keys(flag.environments).length > 0);
}

/** Whether `flag` is in the environment `key`. */
export function inEnvironment(flag: FlagDto, key: string): boolean {
  return key in flag.environments;
}

export function formatValue(value: FlagValue): string {
  return String(value);
}

export type RolloutStepStatus = 'done' | 'live' | 'upcoming';

export function stepStatus(index: number, progress: RolloutProgress): RolloutStepStatus {
  if (index < progress.liveIndex) {
    return 'done';
  }
  return index === progress.liveIndex ? 'live' : 'upcoming';
}

/** Whole-number weights for `count` variants that add up to 100, larger ones first. */
export function evenWeights(count: number): number[] {
  if (count <= 0) {
    return [];
  }
  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

/** A flag key made from a name: `New checkout flow` becomes `new-checkout-flow`. */
export function toFlagKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+$/, '');
}

/** Sums weights, as the A/B test dialog checks them against 100. */
export function totalWeight(weights: readonly { weight: number }[]): number {
  return weights.reduce((sum, variant) => sum + variant.weight, 0);
}

export function describeServing(
  flag: Pick<FlagDto, 'values'>,
  state: FlagEnvironmentStateDto,
  now: number,
): ServingSummary {
  const off = formatValue(offValue(flag));

  if (state.killedAt) {
    return {
      kind: 'killed',
      label: 'Killed',
      tone: 'stop',
      detail: `serving ${off}`,
      segments: [],
      sentence: `${off} for everyone`,
    };
  }
  if (!state.enabled) {
    return {
      kind: 'off',
      label: 'Off',
      tone: 'muted',
      detail: `serving ${off}`,
      segments: [],
      sentence: `${off} for everyone`,
    };
  }

  const { strategy } = state;
  switch (strategy.kind) {
    case 'everyone': {
      const value = formatValue(strategy.serve);
      return {
        kind: 'everyone',
        label: 'On · 100%',
        tone: 'ink',
        detail: 'all users',
        segments: [{ percentage: 100, color: 'var(--color-go)' }],
        sentence: `${value} for everyone`,
      };
    }
    case 'rollout': {
      const progress = rolloutProgress(strategy, now);
      const detail =
        strategy.pausedAt !== null
          ? 'paused'
          : progress.next
            ? `${progress.next.percentage}% ${timeUntil(progress.next.startsAt, now)}`
            : 'complete';
      return {
        kind: 'rollout',
        label: `Rollout ${progress.percentage}%`,
        tone: 'ink',
        detail,
        segments: [{ percentage: progress.percentage, color: 'var(--color-cobalt)' }],
        sentence: `${formatValue(strategy.serve)} for ${progress.percentage}% of users`,
      };
    }
    case 'ab-test':
      return {
        kind: 'ab-test',
        label: 'A/B test',
        tone: 'ink',
        detail: strategy.variants.map((variant) => variant.weight).join(' / '),
        segments: strategy.variants.map((variant, i) => ({
          percentage: variant.weight,
          color: variantColor(i).fill,
        })),
        sentence: `split ${strategy.variants.length} ways`,
      };
    default: {
      // Targeting, the one kind left.
      const count = strategy.rules.length;
      return {
        kind: 'targeting',
        label: 'Targeted',
        tone: 'ink',
        detail: `${count} ${count === 1 ? 'rule' : 'rules'}`,
        segments: null,
        note: [...new Set(strategy.rules.map((rule) => rule.attribute))].join(', '),
        sentence: `${count} targeting ${count === 1 ? 'rule' : 'rules'}`,
      };
    }
  }
}
