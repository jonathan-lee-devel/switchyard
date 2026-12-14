import { formatWait } from './rate-limits.js';

describe('formatWait', () => {
  it('counts seconds under a minute, and whole minutes after', () => {
    expect(formatWait(0)).toBe('1 second');
    expect(formatWait(1)).toBe('1 second');
    expect(formatWait(42)).toBe('42 seconds');
    expect(formatWait(60)).toBe('1 minute');
    expect(formatWait(61)).toBe('2 minutes');
    expect(formatWait(300)).toBe('5 minutes');
  });
});
