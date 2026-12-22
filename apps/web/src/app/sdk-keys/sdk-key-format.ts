import type { SdkKeyDto } from '@jdevel/switchyard-common';
import { DAY_MS, timeAgo } from '../flags/time';

/**
 * The public part of a key, `sysdk_<id>_`, shown while its secret is hidden. It is
 * enough to tell keys apart. The secret is base64url, which has underscores of its
 * own, so the public part ends at the second underscore, not the last.
 */
export function keyPrefix(key: string): string {
  const idEnd = key.indexOf('_', key.indexOf('_') + 1);
  return idEnd < 0 ? key : key.slice(0, idEnd + 1);
}

/** How a key's last use reads: used within the day, longer ago, or never. */
export type LastUsedTone = 'recent' | 'idle' | 'never';

export interface LastUsed {
  readonly text: string;
  readonly tone: LastUsedTone;
}

/** When an app last used a key, such as `just now` or `3d ago`, and how recent that is. */
export function describeLastUsed(lastUsedAt: string | null, now: number): LastUsed {
  if (lastUsedAt === null) {
    return { text: 'never', tone: 'never' };
  }
  return {
    text: timeAgo(lastUsedAt, now),
    tone: now - Date.parse(lastUsedAt) < DAY_MS ? 'recent' : 'idle',
  };
}

/** An environment's keys in a few words, for its row in the environments table. */
export interface KeysSummary {
  /** `No keys`, `1 key`, `3 keys`. */
  readonly count: string;
  readonly detail: string;
  /** True when there are none, so no app can connect. */
  readonly missing: boolean;
}

export function summarizeKeys(keys: readonly SdkKeyDto[], now: number): KeysSummary {
  if (keys.length === 0) {
    return { count: 'No keys', detail: "apps can't connect until it has one", missing: true };
  }
  const count = keys.length === 1 ? '1 key' : `${keys.length} keys`;
  // ISO-8601 times in UTC sort as strings.
  const latest = keys.reduce<string | null>(
    (newest, sdkKey) =>
      sdkKey.lastUsedAt !== null && (newest === null || sdkKey.lastUsedAt > newest)
        ? sdkKey.lastUsedAt
        : newest,
    null,
  );
  return {
    count,
    detail: latest ? `last used ${timeAgo(latest, now)}` : 'not used yet',
    missing: false,
  };
}

/** The day a key was created, such as `Dec 14, 2026`. */
export function formatCreated(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
