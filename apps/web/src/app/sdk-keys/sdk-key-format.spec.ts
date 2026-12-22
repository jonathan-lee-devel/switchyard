import type { SdkKeyDto } from '@jdevel/switchyard-common';
import { DAY_MS, MINUTE_MS } from '../flags/time';
import { describeLastUsed, formatCreated, keyPrefix, summarizeKeys } from './sdk-key-format';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

function sdkKey(lastUsedAt: string | null): SdkKeyDto {
  return {
    id: '0123456789abcdef',
    project: 'web',
    environment: 'staging',
    name: 'Web app',
    key: `sysdk_0123456789abcdef_${'x'.repeat(43)}`,
    createdAt: ago(DAY_MS),
    lastUsedAt,
  };
}

describe('keyPrefix', () => {
  it('keeps the prefix and id, and drops the secret', () => {
    expect(keyPrefix(`sysdk_0123456789abcdef_${'Ab_-'.repeat(10)}xyz`)).toBe(
      'sysdk_0123456789abcdef_',
    );
  });
});

describe('describeLastUsed', () => {
  it('calls a use within the day recent, and older ones idle', () => {
    expect(describeLastUsed(ago(20_000), NOW)).toEqual({ text: 'just now', tone: 'recent' });
    expect(describeLastUsed(ago(5 * MINUTE_MS), NOW)).toEqual({ text: '5m ago', tone: 'recent' });
    expect(describeLastUsed(ago(3 * DAY_MS), NOW)).toEqual({ text: '3d ago', tone: 'idle' });
  });

  it('says never for a key no app has used', () => {
    expect(describeLastUsed(null, NOW)).toEqual({ text: 'never', tone: 'never' });
  });
});

describe('summarizeKeys', () => {
  it('counts the keys and gives the latest use', () => {
    expect(summarizeKeys([sdkKey(ago(3 * DAY_MS)), sdkKey(ago(2 * MINUTE_MS))], NOW)).toEqual({
      count: '2 keys',
      detail: 'last used 2m ago',
      missing: false,
    });
    expect(summarizeKeys([sdkKey(ago(DAY_MS))], NOW).count).toBe('1 key');
  });

  it('says when no key has been used yet', () => {
    expect(summarizeKeys([sdkKey(null)], NOW).detail).toBe('not used yet');
  });

  it("warns that apps can't connect without a key", () => {
    expect(summarizeKeys([], NOW)).toEqual({
      count: 'No keys',
      detail: "apps can't connect until it has one",
      missing: true,
    });
  });
});

describe('formatCreated', () => {
  it('gives the day', () => {
    expect(formatCreated('2026-12-14T12:00:00Z')).toBe('Dec 14, 2026');
  });
});
