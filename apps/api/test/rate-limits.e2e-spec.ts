import type { NestNodeApplication } from '@nestjs/platform-node';
import { SDK_FLAGS_PATH } from '@jdevel/switchyard-common';
import { DEFAULT_RATE_LIMIT, SDK_RATE_LIMIT, SIGN_IN_RATE_LIMIT } from '../src/rate-limits.js';
import { TEST_ADMIN } from './test-admin.js';
import { createTestApp, signIn } from './test-app.js';

const wrongPassword = { ...TEST_ADMIN, password: 'not the password' };

describe('Rate limits (e2e)', () => {
  let app: NestNodeApplication;

  afterEach(async () => {
    await app.close();
  });

  /** Sends `count` sign-ins one after another and returns their status codes. */
  async function signInTimes(count: number, headers: Record<string, string> = {}, from?: string) {
    const statuses: number[] = [];
    for (let i = 0; i < count; i++) {
      // oxlint-disable-next-line no-await-in-loop -- each try must land after the last
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        payload: wrongPassword,
        headers,
        ...(from ? { remoteAddress: from } : {}),
      });
      statuses.push(res.statusCode);
    }
    return statuses;
  }

  describe('without a trusted proxy', () => {
    beforeEach(async () => {
      app = await createTestApp();
    });

    it('allows a few sign-ins a minute, then makes the client wait five minutes', async () => {
      const statuses = await signInTimes(SIGN_IN_RATE_LIMIT.limit);
      expect(statuses.every((status) => status === 401)).toBe(true);

      const blocked = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in',
        payload: TEST_ADMIN,
      });

      expect(blocked.statusCode).toBe(429);
      expect(blocked.json()).toMatchObject({
        message: 'Too many requests. Try again in 5 minutes.',
      });
      expect(Number(blocked.headers['retry-after'])).toBe(300);
    });

    it('counts each client address on its own', async () => {
      await signInTimes(SIGN_IN_RATE_LIMIT.limit + 1, {}, '203.0.113.7');

      expect(await signInTimes(1, {}, '203.0.113.8')).toEqual([401]);
    });

    it('ignores X-Forwarded-For, which any client can send', async () => {
      await signInTimes(SIGN_IN_RATE_LIMIT.limit);

      expect(await signInTimes(1, { 'x-forwarded-for': '198.51.100.1' })).toEqual([429]);
    });

    it('limits each other route too, more loosely, and leaves out the health check', async () => {
      const cookie = await signIn(app);
      const listed = await Promise.all(
        Array.from({ length: DEFAULT_RATE_LIMIT.limit + 1 }, () =>
          app.inject({ method: 'GET', url: '/api/projects', headers: { cookie } }),
        ),
      );
      expect(listed.filter((res) => res.statusCode === 200)).toHaveLength(DEFAULT_RATE_LIMIT.limit);
      expect(listed.filter((res) => res.statusCode === 429)).toHaveLength(1);

      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);
    });
  });

  describe('without a session', () => {
    beforeEach(async () => {
      app = await createTestApp();
    });

    it('counts requests the sign-in check would refuse anyway', async () => {
      const answers = await Promise.all(
        Array.from({ length: DEFAULT_RATE_LIMIT.limit + 1 }, () =>
          app.inject({ method: 'GET', url: '/api/projects' }),
        ),
      );

      expect(answers.filter((res) => res.statusCode === 401)).toHaveLength(
        DEFAULT_RATE_LIMIT.limit,
      );
      expect(answers.filter((res) => res.statusCode === 429)).toHaveLength(1);
    });
  });

  describe('on the SDK routes', () => {
    beforeEach(async () => {
      app = await createTestApp();
    });

    it('allows far more than the admin limit, then refuses in a way the site can read', async () => {
      expect(SDK_RATE_LIMIT.limit).toBeGreaterThan(DEFAULT_RATE_LIMIT.limit);
      const origin = 'https://app.example.com';

      // No key: each is refused, and still counts.
      const answers = await Promise.all(
        Array.from({ length: SDK_RATE_LIMIT.limit + 1 }, () =>
          app.inject({ method: 'GET', url: SDK_FLAGS_PATH, headers: { origin } }),
        ),
      );

      expect(answers.filter((res) => res.statusCode === 401)).toHaveLength(SDK_RATE_LIMIT.limit);
      const blocked = answers.filter((res) => res.statusCode === 429);
      expect(blocked).toHaveLength(1);
      expect(blocked[0]?.headers['retry-after']).toEqual(expect.any(String));
      expect(blocked[0]?.headers['access-control-allow-origin']).toBe('*');
    });
  });

  describe('behind a trusted proxy', () => {
    beforeEach(async () => {
      // As on Railway: the edge and nginx reach the API over private addresses.
      app = await createTestApp({ trustProxy: 'loopback, uniquelocal' });
    });

    it('counts the client the proxy names, not the proxy', async () => {
      await signInTimes(SIGN_IN_RATE_LIMIT.limit + 1, { 'x-forwarded-for': '203.0.113.7' });

      expect(await signInTimes(1, { 'x-forwarded-for': '203.0.113.8' })).toEqual([401]);
      expect(await signInTimes(1, { 'x-forwarded-for': '203.0.113.7' })).toEqual([429]);
    });

    it("can't be fooled by a client that names itself before the proxy does", async () => {
      await signInTimes(SIGN_IN_RATE_LIMIT.limit, { 'x-forwarded-for': '203.0.113.7' });

      expect(await signInTimes(1, { 'x-forwarded-for': '198.51.100.1, 203.0.113.7' })).toEqual([
        429,
      ]);
    });
  });
});
