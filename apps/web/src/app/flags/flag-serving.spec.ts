import {
  type FlagEnvironmentStateDto,
  type FlagStrategyDto,
  rolloutProgress,
} from '@jdevel/switchyard-common';
import { describeServing, evenWeights, stepStatus, toFlagKey, totalWeight } from './flag-serving';
import { DAY_MS } from './time';

const now = Date.parse('2026-12-14T12:00:00Z');
const at = (days: number) => new Date(now + days * DAY_MS).toISOString();
const booleanFlag = { values: [false, true] };

function on(strategy: FlagStrategyDto): FlagEnvironmentStateDto {
  return { enabled: true, killedAt: null, strategy };
}

describe('stepStatus', () => {
  const steps = [
    { percentage: 5, startsAt: at(-4) },
    { percentage: 25, startsAt: at(-2) },
    { percentage: 50, startsAt: at(2) },
  ];

  it('marks the steps before the live one done, and the rest upcoming', () => {
    const progress = rolloutProgress({ steps, pausedAt: null }, now);

    expect([0, 1, 2].map((i) => stepStatus(i, progress))).toEqual(['done', 'live', 'upcoming']);
  });

  it("keeps a paused rollout's steps where they were when paused", () => {
    const progress = rolloutProgress({ steps, pausedAt: at(-3) }, now);

    expect([0, 1, 2].map((i) => stepStatus(i, progress))).toEqual(['live', 'upcoming', 'upcoming']);
  });
});

describe('describeServing', () => {
  it('reports a killed flag ahead of its strategy', () => {
    const state = { ...on({ kind: 'everyone', serve: true }), killedAt: at(0) };

    expect(describeServing(booleanFlag, state, now)).toMatchObject({
      kind: 'killed',
      label: 'Killed',
      tone: 'danger',
      detail: 'serving false',
    });
  });

  it('reports a flag that is off', () => {
    const state = { ...on({ kind: 'everyone', serve: true }), enabled: false };

    expect(describeServing(booleanFlag, state, now)).toMatchObject({ kind: 'off', tone: 'muted' });
  });

  it('reports a rollout with its current share and next step', () => {
    const state = on({
      kind: 'rollout',
      serve: true,
      bucketBy: 'userId',
      pausedAt: null,
      steps: [
        { percentage: 25, startsAt: at(-1) },
        { percentage: 50, startsAt: at(2) },
      ],
    });

    expect(describeServing(booleanFlag, state, now)).toMatchObject({
      label: 'Rollout 25%',
      detail: '50% in 2d',
      sentence: 'true for 25% of users',
      segments: [{ percentage: 25 }],
    });
  });

  it('reports an A/B test as its weights', () => {
    const state = on({
      kind: 'ab-test',
      bucketBy: 'userId',
      startedAt: at(-1),
      variants: [
        { value: 'a', weight: 34 },
        { value: 'b', weight: 33 },
        { value: 'c', weight: 33 },
      ],
    });

    const summary = describeServing({ values: ['a', 'b', 'c'] }, state, now);

    expect(summary.detail).toBe('34 / 33 / 33');
    expect(summary.segments?.map((segment) => segment.percentage)).toEqual([34, 33, 33]);
  });

  it('reports targeting by its rule count and the attributes it reads', () => {
    const state = on({
      kind: 'targeting',
      fallthrough: false,
      rules: [
        { attribute: 'plan', operator: 'is-one-of', values: ['enterprise'], serve: true },
        { attribute: 'email', operator: 'ends-with', values: ['@acme.io'], serve: true },
        { attribute: 'plan', operator: 'is-one-of', values: ['business'], serve: true },
      ],
    });

    expect(describeServing(booleanFlag, state, now)).toMatchObject({
      detail: '3 rules',
      segments: null,
      note: 'plan, email',
    });
  });
});

describe('evenWeights', () => {
  it.each([
    [2, [50, 50]],
    [3, [34, 33, 33]],
    [6, [17, 17, 17, 17, 16, 16]],
    [0, []],
  ])('splits %i variants as %j', (count, weights) => {
    expect(evenWeights(count)).toEqual(weights);
    expect(totalWeight(weights.map((weight) => ({ weight })))).toBe(count ? 100 : 0);
  });
});

describe('toFlagKey', () => {
  it.each([
    ['New checkout flow', 'new-checkout-flow'],
    ['  Search: backend v2!  ', 'search-backend-v2'],
    ['2FA prompt', 'fa-prompt'],
    ['', ''],
  ])('turns "%s" into "%s"', (name, key) => {
    expect(toFlagKey(name)).toBe(key);
  });
});
