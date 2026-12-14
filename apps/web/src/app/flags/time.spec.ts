import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  fromDateTimeLocal,
  shortDuration,
  timeAgo,
  timeUntil,
  toDateTimeLocal,
} from './time';

describe('shortDuration', () => {
  it.each([
    [30_000, '1m'],
    [14 * MINUTE_MS, '14m'],
    [2 * HOUR_MS + 29 * MINUTE_MS, '2h'],
    [2 * DAY_MS - HOUR_MS, '2d'],
    [3 * DAY_MS, '3d'],
    [15 * DAY_MS, '2w'],
    [-2 * HOUR_MS, '2h'],
  ])('reads %i ms as %s', (ms, text) => {
    expect(shortDuration(ms)).toBe(text);
  });
});

describe('timeAgo and timeUntil', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');

  it('says how long ago a time was', () => {
    expect(timeAgo('2026-12-14T10:00:00Z', now)).toBe('2h ago');
    expect(timeAgo('2026-12-14T11:59:30Z', now)).toBe('just now');
  });

  it('says how long until a time', () => {
    expect(timeUntil('2026-12-16T12:00:00Z', now)).toBe('in 2d');
    expect(timeUntil('2026-12-14T11:00:00Z', now)).toBe('now');
  });
});

describe('datetime-local conversion', () => {
  it('round-trips an ISO time to the minute', () => {
    const iso = new Date(2026, 11, 16, 9, 30).toISOString();

    expect(toDateTimeLocal(iso)).toBe('2026-12-16T09:30');
    expect(fromDateTimeLocal('2026-12-16T09:30')).toBe(iso);
  });

  it('rejects an empty or malformed value', () => {
    expect(fromDateTimeLocal('')).toBeNull();
    expect(fromDateTimeLocal('not a date')).toBeNull();
  });
});
