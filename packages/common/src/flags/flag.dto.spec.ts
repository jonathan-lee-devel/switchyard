import { FLAG_KEY_PATTERN, type FlagDto, offValue, onValue, toFlagConfig } from './flag.dto.js';

describe('FLAG_KEY_PATTERN', () => {
  it.each(['checkout-v2', 'recs', 'search-backend-v2', 'a1'])('accepts %s', (key) => {
    expect(FLAG_KEY_PATTERN.test(key)).toBe(true);
  });

  it.each(['', 'Checkout', '2fa', '-lead', 'trail-', 'double--dash', 'snake_case', 'sp ace'])(
    'rejects "%s"',
    (key) => {
      expect(FLAG_KEY_PATTERN.test(key)).toBe(false);
    },
  );
});

describe('offValue and onValue', () => {
  it('reads false and true from a boolean flag', () => {
    const flag = { values: [false, true] };

    expect(offValue(flag)).toBe(false);
    expect(onValue(flag)).toBe(true);
  });

  it('treats the first variant as the control', () => {
    const flag = { values: ['control', 'b', 'c'] };

    expect(offValue(flag)).toBe('control');
    expect(onValue(flag)).toBe('b');
  });
});

describe('toFlagConfig', () => {
  const flag: FlagDto = {
    key: 'dark-mode',
    name: 'Dark mode',
    description: 'Admin-only text',
    type: 'boolean',
    values: [false, true],
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T01:00:00.000Z',
    environments: {
      production: {
        enabled: true,
        killedAt: '2026-12-14T02:00:00.000Z',
        strategy: { kind: 'everyone', serve: true },
      },
    },
  };

  it("keeps what an app needs and leaves out the admin's text", () => {
    expect(toFlagConfig(flag, 'production')).toEqual({
      key: 'dark-mode',
      type: 'boolean',
      values: [false, true],
      enabled: true,
      killed: true,
      strategy: { kind: 'everyone', serve: true },
      updatedAt: '2026-12-14T01:00:00.000Z',
    });
  });

  it('is null for an environment the flag has no state in', () => {
    expect(toFlagConfig(flag, 'staging')).toBeNull();
  });
});
