import { FLAG_KEY_PATTERN, offValue, onValue } from './flag.dto.js';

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
