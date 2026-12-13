import { formatUptime } from './format-uptime';

describe('formatUptime', () => {
  it.each([
    [0, '0s'],
    [45, '45s'],
    [61, '1m 1s'],
    [3 * 3_600 + 12 * 60 + 5, '3h 12m'],
    [2 * 86_400 + 4 * 3_600 + 59, '2d 4h'],
  ])('formats %i seconds as %s', (seconds, expected) => {
    expect(formatUptime(seconds)).toBe(expected);
  });

  it('drops fractions and never goes negative', () => {
    expect(formatUptime(59.9)).toBe('59s');
    expect(formatUptime(-5)).toBe('0s');
  });
});
