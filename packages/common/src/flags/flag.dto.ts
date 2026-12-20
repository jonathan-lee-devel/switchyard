/** What a flag serves: a plain switch, or one of several named string values. */
export const FlagType = {
  Boolean: 'boolean',
  Variants: 'variants',
} as const;

export type FlagType = (typeof FlagType)[keyof typeof FlagType];

/** A value a flag can serve to an app. Boolean flags serve booleans, variant flags strings. */
export type FlagValue = boolean | string;

/** One stage of a gradual rollout: from `startsAt` on, `percentage` of users get the value. */
export interface RolloutStepDto {
  /** 1 to 100. */
  percentage: number;
  /** ISO-8601 time the step takes effect. */
  startsAt: string;
}

/** One arm of an A/B test and the share of traffic it gets. */
export interface VariantWeightDto {
  value: FlagValue;
  /** 0 to 100. The weights of a test add up to 100. */
  weight: number;
}

/** How a targeting rule compares a user attribute with its values. */
export const TargetingOperator = {
  IsOneOf: 'is-one-of',
  IsNotOneOf: 'is-not-one-of',
  StartsWith: 'starts-with',
  EndsWith: 'ends-with',
  Contains: 'contains',
} as const;

export type TargetingOperator = (typeof TargetingOperator)[keyof typeof TargetingOperator];

/** Serves `serve` to users whose `attribute` matches one of `values` under `operator`. */
export interface TargetingRuleDto {
  attribute: string;
  operator: TargetingOperator;
  values: string[];
  serve: FlagValue;
}

/** Serves one value to every user. */
export interface EveryoneStrategyDto {
  kind: 'everyone';
  serve: FlagValue;
}

/** Serves `serve` to a growing share of users, and the flag's off value to the rest. */
export interface RolloutStrategyDto {
  kind: 'rollout';
  serve: FlagValue;
  /** In order: both percentages and start times increase. */
  steps: RolloutStepDto[];
  /** The user attribute hashed to pick who is in, so a user keeps their answer as it grows. */
  bucketBy: string;
  /**
   * ISO-8601 time the rollout was paused, or null while it runs. A paused rollout serves
   * the step that was live then, and its later steps wait: resuming moves each step that
   * had not started later by as long as the pause lasted. Only the API sets it, through
   * `UpdateFlagDto.paused`.
   */
  pausedAt: string | null;
}

/** A rollout as the admin sends it: the API keeps track of pausing itself. */
export type RolloutStrategyInputDto = Omit<RolloutStrategyDto, 'pausedAt'>;

/** Splits users between variants by weight. */
export interface AbTestStrategyDto {
  kind: 'ab-test';
  variants: VariantWeightDto[];
  bucketBy: string;
  /** ISO-8601 time the test started. */
  startedAt: string;
}

/** Serves by user attributes. Rules run in order and the first match wins. */
export interface TargetingStrategyDto {
  kind: 'targeting';
  rules: TargetingRuleDto[];
  /** Served when no rule matches. */
  fallthrough: FlagValue;
}

/** How a flag that is on decides what each user gets. */
export type FlagStrategyDto =
  EveryoneStrategyDto | RolloutStrategyDto | AbTestStrategyDto | TargetingStrategyDto;

/** A strategy as the admin sends it, which for a rollout leaves out `pausedAt`. */
export type FlagStrategyInputDto =
  EveryoneStrategyDto | RolloutStrategyInputDto | AbTestStrategyDto | TargetingStrategyDto;

export type FlagStrategyKind = FlagStrategyDto['kind'];

/** A flag's state in one environment. */
export interface FlagEnvironmentStateDto {
  /** Off serves the flag's off value to everyone and leaves the strategy as it was. */
  enabled: boolean;
  /**
   * When the kill switch was pulled, or null. A killed flag serves its off value until
   * restored. A rollout's steps keep their times meanwhile; pausing it holds them.
   */
  killedAt: string | null;
  strategy: FlagStrategyDto;
}

/** A feature flag, as `GET /api/projects/:project/flags` lists it. */
export interface FlagDto {
  /**
   * Identifier used in code, such as `checkout-v2`. Lowercase letters, digits and dashes;
   * unique within its project.
   */
  key: string;
  name: string;
  description: string;
  type: FlagType;
  /**
   * Every value the flag can serve. The first is its off value: `[false, true]` for a
   * boolean flag, and the control for a variant flag.
   */
  values: FlagValue[];
  /** ISO-8601. */
  createdAt: string;
  /** ISO-8601. */
  updatedAt: string;
  /**
   * The flag's state in each environment it is in, keyed by environment key. A flag
   * is in at least one environment.
   */
  environments: Record<string, FlagEnvironmentStateDto>;
}

/** Body of `POST /api/projects/:project/flags`. */
export interface CreateFlagDto {
  key: string;
  name: string;
  description: string;
  type: FlagType;
  /** The string values of a variant flag, control first. Ignored for boolean flags. */
  values?: string[];
  /**
   * Keys of the environments the flag starts on in. It is added to every environment of
   * its project,
   * and starts off everywhere else.
   */
  enabledIn: string[];
}

/** Body of `PATCH /api/projects/:project/flags/:key`: a change to the flag in one environment. */
export interface UpdateFlagDto {
  environment: string;
  enabled?: boolean;
  /** True pulls the kill switch; false restores the flag. */
  killed?: boolean;
  /**
   * Replaces the strategy. A new schedule for a paused rollout stays paused, from now:
   * its times were chosen as of now.
   */
  strategy?: FlagStrategyInputDto;
  /**
   * True pauses the environment's rollout; false resumes it, moving its steps that had not
   * started later by as long as it was paused. Only a rollout can be paused.
   */
  paused?: boolean;
  /** New string values of a variant flag, control first. */
  values?: string[];
}

/** Flag keys: lowercase letters, digits and single dashes, starting with a letter. */
export const FLAG_KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The off value: what a flag serves when it is off or killed. */
export function offValue(flag: Pick<FlagDto, 'values'>): FlagValue {
  return flag.values[0] ?? false;
}

/** The value a boolean flag serves when on, or a variant flag's first non-control value. */
export function onValue(flag: Pick<FlagDto, 'values'>): FlagValue {
  return flag.values[1] ?? flag.values[0] ?? true;
}

/**
 * What an app needs to evaluate one flag in one environment: no names or descriptions,
 * which only the admin uses. Sent to SDKs, so anyone with the environment's SDK key, which
 * ships inside apps, can read it, targeting rules included.
 */
export interface FlagConfigDto {
  key: string;
  type: FlagType;
  /** As on `FlagDto`: the first value is what the flag serves when off or killed. */
  values: FlagValue[];
  enabled: boolean;
  killed: boolean;
  strategy: FlagStrategyDto;
  /** ISO-8601. Lets a client ignore an update older than what it holds. */
  updatedAt: string;
}

/**
 * Event names on the SDK's stream (`SDK_STREAM_PATH`). The stream opens with a
 * `snapshot` of every flag in the key's environment, then sends a `flag` event each time
 * one changes or is added, and a `flag-removed` event when one is removed from the
 * environment.
 */
export const FlagStreamEvent = {
  Snapshot: 'snapshot',
  Flag: 'flag',
  FlagRemoved: 'flag-removed',
} as const;

export type FlagStreamEvent = (typeof FlagStreamEvent)[keyof typeof FlagStreamEvent];

/**
 * Data of a `flag-removed` event: the flag is no longer in the environment, so an app
 * falls back to the default it evaluates the flag with.
 */
export interface FlagRemovedDto {
  key: string;
}

/**
 * Data of a `snapshot` event: every flag in the environment. `SDK_FLAGS_PATH` answers
 * the same.
 */
export interface FlagSnapshotDto {
  /** Key of the project the SDK key belongs to. */
  project: string;
  environment: string;
  flags: FlagConfigDto[];
}

/**
 * A flag's config in one environment, or null when it has no state there. Off and
 * killed flags keep their strategy, so restoring them needs no other data.
 */
export function toFlagConfig(flag: FlagDto, environment: string): FlagConfigDto | null {
  const state = flag.environments[environment];
  if (!state) {
    return null;
  }
  return {
    key: flag.key,
    type: flag.type,
    values: flag.values,
    enabled: state.enabled,
    killed: state.killedAt !== null,
    strategy: state.strategy,
    updatedAt: flag.updatedAt,
  };
}
