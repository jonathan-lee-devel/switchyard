import type { FlagStrategyDto } from '@jdevel/switchyard-common';
import { servedValues, strategyProblem } from './flag-rules.js';

const values = ['a', 'b', 'c'];

describe('servedValues', () => {
  it('collects every value a targeting strategy can serve, fallthrough included', () => {
    const strategy: FlagStrategyDto = {
      kind: 'targeting',
      fallthrough: 'a',
      rules: [{ attribute: 'plan', operator: 'is-one-of', values: ['pro'], serve: 'b' }],
    };

    expect(servedValues(strategy)).toEqual(['b', 'a']);
  });
});

describe('strategyProblem', () => {
  it('accepts a strategy that serves only the flag values', () => {
    expect(strategyProblem({ kind: 'everyone', serve: 'b' }, values)).toBeNull();
  });

  it('names a value the flag does not have', () => {
    expect(strategyProblem({ kind: 'everyone', serve: true }, values)).toBe(
      'The flag has no value true.',
    );
  });

  it('refuses an A/B test that lists a value twice', () => {
    const strategy: FlagStrategyDto = {
      kind: 'ab-test',
      bucketBy: 'userId',
      startedAt: '2026-12-14T00:00:00Z',
      variants: [
        { value: 'a', weight: 50 },
        { value: 'a', weight: 50 },
      ],
    };

    expect(strategyProblem(strategy, values)).toBe(
      'Each variant of an A/B test needs a different value.',
    );
  });
});
