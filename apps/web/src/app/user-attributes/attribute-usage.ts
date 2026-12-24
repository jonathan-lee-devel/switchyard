import {
  type EnvironmentDto,
  type FlagDto,
  type FlagStrategyKind,
  strategyAttributes,
} from '@jdevel/switchyard-common';

/** One way a flag uses an attribute, and the environments it does so in. */
export interface AttributeUse {
  readonly kind: FlagStrategyKind;
  readonly environments: readonly EnvironmentDto[];
}

/** A flag that uses an attribute somewhere. */
export interface AttributeUser {
  readonly flag: FlagDto;
  readonly uses: readonly AttributeUse[];
}

/** Strategies as they read mid-sentence. */
const KIND_NOUNS: Readonly<Record<FlagStrategyKind, string>> = {
  everyone: 'everyone',
  rollout: 'rollout',
  'ab-test': 'A/B test',
  targeting: 'targeting',
};

/**
 * The flags that use the attribute `name` in any of `environments`. One that is off or
 * killed there counts: it keeps its strategy, so turning it on uses the attribute again.
 */
export function attributeUsers(
  name: string,
  flags: readonly FlagDto[],
  environments: readonly EnvironmentDto[],
): AttributeUser[] {
  return flags.flatMap((flag) => {
    const byKind = new Map<FlagStrategyKind, EnvironmentDto[]>();
    for (const environment of environments) {
      const strategy = flag.environments[environment.key]?.strategy;
      if (strategy && strategyAttributes(strategy).includes(name)) {
        byKind.set(strategy.kind, [...(byKind.get(strategy.kind) ?? []), environment]);
      }
    }
    return byKind.size === 0
      ? []
      : [{ flag, uses: [...byKind].map(([kind, envs]) => ({ kind, environments: envs })) }];
  });
}

/** How many flags, such as `2 flags`. */
export function flagCount(count: number): string {
  return `${count} ${count === 1 ? 'flag' : 'flags'}`;
}

/** What the flags use the attribute for, such as `rollout, A/B test`. */
export function describeKinds(users: readonly AttributeUser[]): string {
  const kinds = new Set(users.flatMap((user) => user.uses.map((use) => use.kind)));
  return [...kinds].map((kind) => KIND_NOUNS[kind]).join(', ');
}
