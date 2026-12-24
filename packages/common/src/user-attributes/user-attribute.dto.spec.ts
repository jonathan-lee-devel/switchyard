import type { TargetingRuleDto } from '../flags/flag.dto.js';
import { USER_ATTRIBUTE_NAME_PATTERN, strategyAttributes } from './user-attribute.dto.js';

const rule = (attribute: string): TargetingRuleDto => ({
  attribute,
  operator: 'is-one-of',
  values: ['x'],
  serve: true,
});

describe('strategyAttributes', () => {
  it('is empty when everyone gets the same value', () => {
    expect(strategyAttributes({ kind: 'everyone', serve: true })).toEqual([]);
  });

  it('is what a rollout or A/B test buckets by', () => {
    expect(
      strategyAttributes({ kind: 'rollout', serve: true, steps: [], bucketBy: 'userId' }),
    ).toEqual(['userId']);
    expect(
      strategyAttributes({ kind: 'ab-test', variants: [], bucketBy: 'orgId', startedAt: '' }),
    ).toEqual(['orgId']);
  });

  it('is each attribute targeting rules check, once', () => {
    expect(
      strategyAttributes({
        kind: 'targeting',
        rules: [rule('plan'), rule('email'), rule('plan')],
        fallthrough: false,
      }),
    ).toEqual(['plan', 'email']);
  });
});

describe('USER_ATTRIBUTE_NAME_PATTERN', () => {
  it("takes the names apps' claims have", () => {
    for (const name of ['userId', 'custom:plan', 'https://example.com/roles', 'größe', '42']) {
      expect(USER_ATTRIBUTE_NAME_PATTERN.test(name)).toBe(true);
    }
  });

  it('refuses names a URL would read as another path', () => {
    for (const name of ['.', '..', '/', '']) {
      expect(USER_ATTRIBUTE_NAME_PATTERN.test(name)).toBe(false);
    }
  });
});
