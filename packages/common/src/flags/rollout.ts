import type {
  FlagStrategyDto,
  FlagStrategyInputDto,
  RolloutStepDto,
  RolloutStrategyDto,
} from './flag.dto.js';

/** Where a rollout's schedule stands at a moment. */
export interface RolloutProgress {
  /** Share of users served: the live step's percentage, or 0 before the first step. */
  readonly percentage: number;
  /** Index of the live step, or -1 before the first one starts. */
  readonly liveIndex: number;
  /** The next step to take effect, unless the rollout is paused or complete. */
  readonly next?: RolloutStepDto;
}

/**
 * How far a rollout has got at `now` (epoch ms). A paused rollout stays where it was when
 * paused, with no next step until it resumes.
 */
export function rolloutProgress(
  strategy: Pick<RolloutStrategyDto, 'steps' | 'pausedAt'>,
  now: number,
): RolloutProgress {
  const at = strategy.pausedAt === null ? now : Math.min(now, Date.parse(strategy.pausedAt));
  // Steps start in order, so the live one is the last that has started.
  const liveIndex = strategy.steps.filter((step) => Date.parse(step.startsAt) <= at).length - 1;
  const percentage = strategy.steps[liveIndex]?.percentage ?? 0;
  const next = strategy.pausedAt === null ? strategy.steps[liveIndex + 1] : undefined;
  return next ? { percentage, liveIndex, next } : { percentage, liveIndex };
}

/**
 * `steps` after a pause from `pausedAt` until `now` (both ISO-8601): each step that had
 * not started when paused starts later by as long as the pause lasted, so the rollout
 * picks up where it stopped.
 */
export function resumeSteps(
  steps: readonly RolloutStepDto[],
  pausedAt: string,
  now: string,
): RolloutStepDto[] {
  const paused = Date.parse(pausedAt);
  const waited = Math.max(0, Date.parse(now) - paused);
  return steps.map((step) => {
    const startsAt = Date.parse(step.startsAt);
    return startsAt <= paused
      ? step
      : { percentage: step.percentage, startsAt: new Date(startsAt + waited).toISOString() };
  });
}

/** What can change a strategy in one request: a new one, pausing or resuming, or both. */
export interface StrategyChange {
  strategy?: FlagStrategyInputDto;
  paused?: boolean;
}

/**
 * The strategy after `change` at `now` (ISO-8601), from `current`. A new rollout runs,
 * unless it replaces a paused one: then it stays paused, from now, as its times were chosen
 * as of now. Pausing or resuming applies to a rollout only, and leaves any other strategy
 * as it is; callers refuse that request first (`pauseProblem`).
 */
export function changeStrategy(
  current: FlagStrategyDto,
  change: StrategyChange,
  now: string,
): FlagStrategyDto {
  const wasPaused = current.kind === 'rollout' && current.pausedAt !== null;
  let next: FlagStrategyDto =
    change.strategy === undefined
      ? current
      : change.strategy.kind === 'rollout'
        ? { ...change.strategy, pausedAt: wasPaused ? now : null }
        : change.strategy;
  if (next.kind !== 'rollout' || change.paused === undefined) {
    return next;
  }
  if (change.paused && next.pausedAt === null) {
    next = { ...next, pausedAt: now };
  } else if (!change.paused && next.pausedAt !== null) {
    next = { ...next, steps: resumeSteps(next.steps, next.pausedAt, now), pausedAt: null };
  }
  return next;
}

/** Why `change` cannot pause or resume the strategy it leaves, or null when it can. */
export function pauseProblem(current: FlagStrategyDto, change: StrategyChange): string | null {
  const kind = (change.strategy ?? current).kind;
  return change.paused !== undefined && kind !== 'rollout' ? 'Only a rollout can be paused.' : null;
}
