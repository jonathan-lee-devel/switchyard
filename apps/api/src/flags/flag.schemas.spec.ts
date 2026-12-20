import { createFlagSchema, strategySchema, updateFlagSchema } from './flag.schemas.js';

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe('createFlagSchema', () => {
  it('trims text and fills in defaults', () => {
    const body = createFlagSchema.parse({ key: 'dark-mode', name: ' Dark mode ', type: 'boolean' });

    expect(body).toEqual({
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean',
      enabledIn: [],
    });
  });

  it('needs values for a variant flag, all different', () => {
    const base = { key: 'hero', name: 'Hero', type: 'variants' };

    expect(messages(createFlagSchema.safeParse(base))).toContain(
      'A variant flag needs its values.',
    );
    expect(messages(createFlagSchema.safeParse({ ...base, values: ['a', 'a'] }))).toContain(
      'Each value must be different.',
    );
  });

  it('refuses a malformed key and unknown fields', () => {
    const result = createFlagSchema.safeParse({
      key: 'Dark Mode',
      name: 'x',
      type: 'boolean',
      admin: true,
    });

    expect(messages(result)).toContain(
      'Keys use lowercase letters, digits and dashes, starting with a letter.',
    );
    expect(messages(result).some((message) => message.includes('admin'))).toBe(true);
  });
});

describe('strategySchema', () => {
  it('needs rollout steps that rise in percentage and time', () => {
    const result = strategySchema.safeParse({
      kind: 'rollout',
      serve: true,
      bucketBy: 'userId',
      steps: [
        { percentage: 50, startsAt: '2026-12-14T00:00:00Z' },
        { percentage: 25, startsAt: '2026-12-15T00:00:00Z' },
      ],
    });

    expect(messages(result)).toEqual([
      'Each step needs a higher percentage and a later start than the one before.',
    ]);
  });

  it('leaves pausing to the API', () => {
    const result = strategySchema.safeParse({
      kind: 'rollout',
      serve: true,
      bucketBy: 'userId',
      pausedAt: '2026-12-14T00:00:00Z',
      steps: [{ percentage: 50, startsAt: '2026-12-14T00:00:00Z' }],
    });

    expect(result.success).toBe(false);
  });

  it('needs A/B weights that add up to 100', () => {
    const result = strategySchema.safeParse({
      kind: 'ab-test',
      bucketBy: 'userId',
      startedAt: '2026-12-14T00:00:00Z',
      variants: [
        { value: 'a', weight: 60 },
        { value: 'b', weight: 30 },
      ],
    });

    expect(messages(result)).toEqual(['Variant weights must add up to 100.']);
  });

  it('refuses an unknown strategy kind', () => {
    expect(strategySchema.safeParse({ kind: 'random', serve: true }).success).toBe(false);
  });
});

describe('updateFlagSchema', () => {
  it('needs the environment the change is for', () => {
    expect(updateFlagSchema.safeParse({ enabled: true }).success).toBe(false);
    expect(updateFlagSchema.parse({ environment: 'staging', killed: true })).toEqual({
      environment: 'staging',
      killed: true,
    });
  });
});
