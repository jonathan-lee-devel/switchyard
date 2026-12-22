import type { NestNodeApplication } from '@nestjs/platform-node';
import { SDK_FLAGS_PATH, SDK_STREAM_PATH, type SdkKeyDto } from '@jdevel/switchyard-common';
import { listenLocally } from './sse.js';
import { createProject, createTestApp, signIn } from './test-app.js';

/** A site an app runs on, calling the API from the browser. */
const APP_ORIGIN = 'https://app.example.com';

describe('CORS (e2e)', () => {
  let app: NestNodeApplication;

  const preflight = (url: string) =>
    app.inject({
      method: 'OPTIONS',
      url,
      headers: {
        origin: APP_ORIGIN,
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization',
      },
    });

  /** A staging SDK key, issued by the admin. */
  const issueKey = async () => {
    const cookie = await signIn(app);
    await createProject(app, cookie);
    const created = await app.inject({
      method: 'POST',
      url: '/api/projects/web/environments/staging/sdk-keys',
      headers: { cookie },
      payload: { name: 'Web app' },
    });
    return created.json<SdkKeyDto>().key;
  };

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('on the SDK routes', () => {
    it.each([SDK_FLAGS_PATH, SDK_STREAM_PATH])(
      'answers a preflight for %s from any site, allowing the key header',
      async (url) => {
        const res = await preflight(url);

        expect(res.statusCode).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe('*');
        expect(res.headers['access-control-allow-methods']).toBe('GET');
        expect(res.headers['access-control-allow-headers']).toBe('Authorization');
        expect(res.headers['access-control-max-age']).toBe('86400');
        expect(res.headers['access-control-allow-credentials']).toBeUndefined();
      },
    );

    it('lets the site read the answer, a refusal included, and exposes Retry-After', async () => {
      const key = await issueKey();

      const ok = await app.inject({
        method: 'GET',
        url: SDK_FLAGS_PATH,
        headers: { origin: APP_ORIGIN, authorization: `Bearer ${key}` },
      });
      const refused = await app.inject({
        method: 'GET',
        url: SDK_FLAGS_PATH,
        headers: { origin: APP_ORIGIN },
      });

      expect(ok.statusCode).toBe(200);
      expect(ok.headers['access-control-allow-origin']).toBe('*');
      expect(ok.headers['access-control-expose-headers']).toBe('Retry-After');
      expect(refused.statusCode).toBe(401);
      expect(refused.headers['access-control-allow-origin']).toBe('*');
    });

    it('lets the site read the stream', async () => {
      const key = await issueKey();
      const base = await listenLocally(app);
      const abort = new AbortController();

      try {
        const res = await fetch(`${base}${SDK_STREAM_PATH}`, {
          headers: { origin: APP_ORIGIN, authorization: `Bearer ${key}` },
          signal: abort.signal,
        });

        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/event-stream');
        expect(res.headers.get('access-control-allow-origin')).toBe('*');
      } finally {
        abort.abort();
      }
    });
  });

  describe('on the admin routes', () => {
    it.each([
      '/api/projects/web/flags',
      '/api/projects/web/environments/staging/sdk-keys',
      '/api/auth/sign-in',
    ])('gives %s no CORS headers, so other sites cannot call it', async (url) => {
      const pre = await preflight(url);
      const res = await app.inject({ method: 'GET', url, headers: { origin: APP_ORIGIN } });

      for (const answer of [pre, res]) {
        expect(answer.headers['access-control-allow-origin']).toBeUndefined();
      }
    });
  });
});
