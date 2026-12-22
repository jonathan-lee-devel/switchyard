import { type FlagSnapshotDto, SDK_FLAGS_PATH } from '@jdevel/switchyard-common';
import type { Timers } from './flag-stream';
import { isFlagSnapshot } from './payloads';

/** How long a server reuses the flags it fetched, across the pages it renders. */
export const SERVER_CACHE_MS = 5_000;

interface Entry {
  readonly fetchedAt: number;
  readonly snapshot: Promise<FlagSnapshotDto | null>;
}

/**
 * Flags a server fetched, by URL and SDK key, shared by every page it renders. Each
 * render would otherwise ask the API once, and one server's many renders come from one
 * address, which the API's SDK rate limit counts together. Renders at the same moment
 * share one request; a snapshot serves for `SERVER_CACHE_MS`, after which the browser's
 * stream brings anything newer.
 */
const cache = new Map<string, Entry>();

export interface ServerFlagsOptions {
  /** The API's origin, absolute: a server has no page to resolve a path against. */
  readonly baseUrl: string;
  readonly sdkKey: string;
  readonly fetch: typeof globalThis.fetch;
  readonly timers: Timers;
  readonly now: number;
  /** How long this render waits; the request itself carries on for the next one. */
  readonly timeoutMs: number;
}

/** The key's flags for a server render, or null when they don't arrive in time. */
export async function serverFlags(options: ServerFlagsOptions): Promise<FlagSnapshotDto | null> {
  const url = `${options.baseUrl.replace(/\/+$/, '')}${SDK_FLAGS_PATH}`;
  const id = `${url} ${options.sdkKey}`;
  let entry = cache.get(id);
  if (!entry || options.now - entry.fetchedAt >= SERVER_CACHE_MS) {
    const snapshot = request(url, options).then((result) => {
      // A failure is not kept: the next render asks again.
      if (result === null && cache.get(id)?.snapshot === snapshot) {
        cache.delete(id);
      }
      return result;
    });
    entry = { fetchedAt: options.now, snapshot };
    cache.set(id, entry);
  }

  let timer: number | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = options.timers.setTimeout(() => resolve(null), options.timeoutMs);
  });
  try {
    return await Promise.race([entry.snapshot, timeout]);
  } finally {
    if (timer !== null) {
      options.timers.clearTimeout(timer);
    }
  }
}

async function request(url: string, options: ServerFlagsOptions): Promise<FlagSnapshotDto | null> {
  try {
    const response = await options.fetch(url, {
      headers: { Authorization: `Bearer ${options.sdkKey}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return null;
    }
    const body: unknown = await response.json();
    return isFlagSnapshot(body) ? body : null;
  } catch {
    return null;
  }
}

/** Forgets every fetched snapshot. For tests. */
export function clearServerFlags(): void {
  cache.clear();
}

/** Whether `url` is absolute, as a server needs. */
export function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
