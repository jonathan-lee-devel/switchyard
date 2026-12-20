import type { RolloutStrategyDto } from './flag.dto.js';
import { changeStrategy, pauseProblem, resumeSteps, rolloutProgress } from './rollout.js';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-12-20T00:00:00.000Z');
const at = (hours: number) => new Date(T0 + hours * HOUR).toISOString();

/** 10% from hour 0, 50% from hour 10, everyone from hour 20. */
function rollout(pausedAt: string | null = null): RolloutStrategyDto {
  return {
    kind: 'rollout',
    serve: true,
    bucketBy: 'userId',
    steps: [
      { percentage: 10, startsAt: at(0) },
      { percentage: 50, startsAt: at(10) },
      { percentage: 100, startsAt: at(20) },
    ],
    pausedAt,
  };
}

describe('rolloutProgress', () => {
  it('is at 0% before the first step', () => {
    const progress = rolloutProgress(rollout(), T0 - HOUR);

    expect(progress).toEqual({ percentage: 0, liveIndex: -1, next: rollout().steps[0] });
  });

  it('serves the last step that has started, and names the next', () => {
    const progress = rolloutProgress(rollout(), T0 + 12 * HOUR);

    expect(progress).toEqual({ percentage: 50, liveIndex: 1, next: rollout().steps[2] });
  });

  it('has no next step once complete', () => {
    expect(rolloutProgress(rollout(), T0 + 30 * HOUR)).toEqual({ percentage: 100, liveIndex: 2 });
  });

  it('holds a paused rollout at the step live when it was paused', () => {
    // Paused at hour 5, so the 50% step at hour 10 never took effect.
    const progress = rolloutProgress(rollout(at(5)), T0 + 30 * HOUR);

    expect(progress).toEqual({ percentage: 10, liveIndex: 0 });
  });

  it('reads a pause that has not begun yet as now', () => {
    expect(rolloutProgress(rollout(at(15)), T0 + 12 * HOUR)).toEqual({
      percentage: 50,
      liveIndex: 1,
    });
  });
});

describe('resumeSteps', () => {
  it('moves the steps that had not started later by the length of the pause', () => {
    // Paused at hour 5 for 3 hours.
    expect(resumeSteps(rollout().steps, at(5), at(8))).toEqual([
      { percentage: 10, startsAt: at(0) },
      { percentage: 50, startsAt: at(13) },
      { percentage: 100, startsAt: at(23) },
    ]);
  });

  it('keeps a step that started exactly when paused', () => {
    expect(resumeSteps(rollout().steps, at(10), at(11))[1]).toEqual({
      percentage: 50,
      startsAt: at(10),
    });
  });

  it('moves nothing for a pause that ends before it began', () => {
    expect(resumeSteps(rollout().steps, at(5), at(4))).toEqual(rollout().steps);
  });
});

describe('changeStrategy', () => {
  const { pausedAt: _, ...input } = rollout();
  const everyone = { kind: 'everyone', serve: true } as const;

  it('pauses a running rollout now', () => {
    expect(changeStrategy(rollout(), { paused: true }, at(5))).toEqual(rollout(at(5)));
  });

  it('keeps the time of a rollout paused again', () => {
    expect(changeStrategy(rollout(at(5)), { paused: true }, at(7))).toEqual(rollout(at(5)));
  });

  it('resumes a paused rollout, moving its later steps', () => {
    const resumed = changeStrategy(rollout(at(5)), { paused: false }, at(8));

    expect(resumed).toEqual({ ...rollout(), steps: resumeSteps(rollout().steps, at(5), at(8)) });
  });

  it('leaves a running rollout running when asked to resume', () => {
    expect(changeStrategy(rollout(), { paused: false }, at(8))).toEqual(rollout());
  });

  it('starts a new rollout running', () => {
    expect(changeStrategy(everyone, { strategy: input }, at(5))).toEqual(rollout());
  });

  it('keeps a new schedule for a paused rollout paused, from now', () => {
    expect(changeStrategy(rollout(at(1)), { strategy: input }, at(5))).toEqual(rollout(at(5)));
  });

  it('can save a new schedule and resume it at once', () => {
    expect(changeStrategy(rollout(at(1)), { strategy: input, paused: false }, at(5))).toEqual(
      rollout(),
    );
  });

  it('replaces a rollout with another strategy', () => {
    expect(changeStrategy(rollout(at(1)), { strategy: everyone }, at(5))).toEqual(everyone);
  });

  it('keeps the strategy when nothing about it changes', () => {
    expect(changeStrategy(rollout(at(1)), {}, at(5))).toEqual(rollout(at(1)));
  });
});

describe('pauseProblem', () => {
  const everyone = { kind: 'everyone', serve: true } as const;

  it('allows pausing a rollout, or a strategy that becomes one', () => {
    expect(pauseProblem(rollout(), { paused: true })).toBeNull();
    const { pausedAt: _, ...input } = rollout();
    expect(pauseProblem(everyone, { strategy: input, paused: true })).toBeNull();
  });

  it('refuses to pause anything else', () => {
    expect(pauseProblem(everyone, { paused: true })).toBe('Only a rollout can be paused.');
    expect(pauseProblem(rollout(), { strategy: everyone, paused: false })).toBe(
      'Only a rollout can be paused.',
    );
  });

  it('has nothing to say when the request does not pause', () => {
    expect(pauseProblem(everyone, {})).toBeNull();
  });
});
