import type { NodeTrustProxy } from '@nestjs/platform-node';

/**
 * Which proxies may say who the client is, from `TRUST_PROXY`: `true` for any, or a
 * comma-separated list of addresses, subnets and names such as `loopback`,
 * `linklocal` and `uniquelocal`. Unset, the client is whoever opened the connection,
 * and `X-Forwarded-For` is ignored, since anyone can send one.
 *
 * The rate limits count requests per client, so behind nginx and a load balancer
 * this must name them, or every visitor counts as the proxy.
 */
export function trustProxyFrom(env: NodeJS.ProcessEnv = process.env): NodeTrustProxy {
  const value = env['TRUST_PROXY']?.trim();
  if (!value || value === 'false') {
    return false;
  }
  return value === 'true' ? true : value;
}
