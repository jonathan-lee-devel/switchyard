import { minutes, type ThrottlerModuleOptions, type ThrottlerOptions } from '@nestjs/throttler';

/**
 * Each route but the health check, per client address: far more than the admin
 * needs, which makes a few requests per page. Every route counts on its own.
 */
export const DEFAULT_RATE_LIMIT = { ttl: minutes(1), limit: 120 } satisfies ThrottlerOptions;

/**
 * Signing in: five tries a minute, then a five-minute wait. Each password check is
 * deliberately slow (scrypt, about 128 MiB), so this also keeps a flood of attempts
 * from exhausting the API.
 */
export const SIGN_IN_RATE_LIMIT = {
  ttl: minutes(1),
  limit: 5,
  blockDuration: minutes(5),
} satisfies ThrottlerOptions;

/**
 * Each SDK route, per client address. Apps' users share addresses behind office and
 * carrier NAT, and each page load fetches the flags and opens the stream, so this is far
 * looser than the admin's. It counts connections: an open stream costs one request.
 */
export const SDK_RATE_LIMIT = { ttl: minutes(1), limit: 600 } satisfies ThrottlerOptions;

/** "30 seconds", "5 minutes": how long a client must wait, rounded up. */
export function formatWait(seconds: number): string {
  if (seconds < 60) {
    const whole = Math.max(1, Math.ceil(seconds));
    return `${whole} second${whole === 1 ? '' : 's'}`;
  }
  const wholeMinutes = Math.ceil(seconds / 60);
  return `${wholeMinutes} minute${wholeMinutes === 1 ? '' : 's'}`;
}

/**
 * `@nestjs/throttler`'s setup. Clients are told by their address (`req.ip`), which
 * behind a proxy needs `TRUST_PROXY` (see `trust-proxy.ts`). Counts are kept in
 * memory, which suits the single API process of a self-hosted instance.
 */
export const throttlerOptions: ThrottlerModuleOptions = {
  throttlers: [DEFAULT_RATE_LIMIT],
  errorMessage: (_context, detail) =>
    `Too many requests. Try again in ${formatWait(detail.timeToBlockExpire)}.`,
};
