import { Controller, Get } from '@nestjs/common';
import type { NestNodeApplication } from '@nestjs/platform-node';
import type { SdkKeyDto } from '@jdevel/switchyard-common';
import type { SdkClient } from '../src/sdk-keys/sdk-key-auth.js';
import { CurrentSdkClient, SdkRoute } from '../src/sdk-keys/sdk-route.js';
import { createProject, createTestApp, signIn } from './test-app.js';

/** A stand-in SDK route that says who signed in. */
@SdkRoute()
@Controller('sdk-probe')
class SdkProbeController {
  @Get()
  whoAmI(@CurrentSdkClient() client: SdkClient): SdkClient {
    return client;
  }
}

function bearer(key: string): Record<string, string> {
  return { authorization: `Bearer ${key}` };
}

describe('Signing in with an SDK key (e2e)', () => {
  let app: NestNodeApplication;
  let cookie: string;
  let sdkKey: SdkKeyDto;

  const get = (url: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'GET', url, headers });

  beforeEach(async () => {
    app = await createTestApp({}, { controllers: [SdkProbeController] });
    cookie = await signIn(app);
    await createProject(app, cookie);
    const created = await app.inject({
      method: 'POST',
      url: '/api/projects/web/environments/staging/sdk-keys',
      headers: { cookie },
      payload: { name: 'Web app' },
    });
    sdkKey = created.json<SdkKeyDto>();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('on an SDK route', () => {
    it("signs the app in as the key, reading the key's environment, and records the use", async () => {
      const res = await get('/api/sdk-probe', bearer(sdkKey.key));

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        keyId: sdkKey.id,
        project: 'web',
        environment: 'staging',
      } satisfies SdkClient);
      await expect
        .poll(async () => {
          const listed = await get('/api/projects/web/environments/staging/sdk-keys', { cookie });
          return listed.json<SdkKeyDto[]>()[0]?.lastUsedAt;
        })
        .toEqual(expect.any(String));
    });

    it('refuses a revoked key', async () => {
      await app.inject({
        method: 'DELETE',
        url: `/api/projects/web/environments/staging/sdk-keys/${sdkKey.id}`,
        headers: { cookie },
      });

      const res = await get('/api/sdk-probe', bearer(sdkKey.key));

      expect(res.statusCode).toBe(401);
      expect(res.headers['www-authenticate']).toContain('error="invalid_token"');
    });

    it('refuses a known id with the wrong secret', async () => {
      const last = sdkKey.key.at(-1) === 'A' ? 'B' : 'A';

      const res = await get('/api/sdk-probe', bearer(`${sdkKey.key.slice(0, -1)}${last}`));

      expect(res.statusCode).toBe(401);
    });

    it('refuses no credentials, and asks for an SDK key', async () => {
      const res = await get('/api/sdk-probe');

      expect(res.statusCode).toBe(401);
      expect(res.headers['www-authenticate']).toBe('Bearer realm="sdk"');
    });

    it("refuses an admin's session cookie", async () => {
      expect((await get('/api/sdk-probe', { cookie })).statusCode).toBe(401);
    });
  });

  describe('on an admin route', () => {
    it.each([
      '/api/projects/web/flags',
      '/api/auth/me',
      '/api/projects/web/environments/staging/sdk-keys',
    ])('counts an SDK key on %s as no credentials', async (url) => {
      const res = await get(url, bearer(sdkKey.key));

      expect(res.statusCode).toBe(401);
      expect(res.headers['www-authenticate'] ?? '').not.toContain('realm="sdk"');
    });

    it('still signs an admin in when an SDK key comes along', async () => {
      const res = await get('/api/auth/me', { cookie, ...bearer(sdkKey.key) });

      expect(res.statusCode).toBe(200);
    });
  });
});
