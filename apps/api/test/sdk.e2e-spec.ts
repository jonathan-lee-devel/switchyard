import type { NestNodeApplication } from '@nestjs/platform-node';
import {
  type FlagConfigDto,
  type FlagSnapshotDto,
  SDK_FLAGS_PATH,
  SDK_STREAM_PATH,
  type SdkKeyDto,
} from '@jdevel/switchyard-common';
import { eventReader, listenLocally } from './sse.js';
import { createProject, createTestApp, signIn } from './test-app.js';

const darkModeOff: FlagConfigDto = {
  key: 'dark-mode',
  type: 'boolean',
  values: [false, true],
  enabled: false,
  killed: false,
  strategy: { kind: 'everyone', serve: true },
  updatedAt: expect.any(String),
};

describe('SDK API (e2e)', () => {
  let app: NestNodeApplication;
  let base: string;
  let abort: AbortController;
  let cookie: string;
  let stagingKey: SdkKeyDto;

  const admin = (method: 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

  const issueKey = async (environment: string) =>
    (
      await admin('POST', `/api/projects/web/environments/${environment}/sdk-keys`, {
        name: 'Web app',
      })
    ).json<SdkKeyDto>();

  const openStream = (key: string) =>
    fetch(`${base}${SDK_STREAM_PATH}`, {
      headers: { authorization: `Bearer ${key}` },
      signal: abort.signal,
    });

  beforeEach(async () => {
    app = await createTestApp();
    base = await listenLocally(app);
    abort = new AbortController();
    cookie = await signIn(app);
    await createProject(app, cookie);
    // On in production only, so a staging key's answers show which environment it read.
    await admin('POST', '/api/projects/web/flags', {
      key: 'dark-mode',
      name: 'Dark mode',
      description: 'Only the admin sees this.',
      type: 'boolean',
      enabledIn: ['production'],
    });
    stagingKey = await issueKey('staging');
  });

  afterEach(async () => {
    abort.abort();
    await app.close();
  });

  describe(`GET ${SDK_FLAGS_PATH}`, () => {
    it("answers the key's environment, without admin-only fields, never cached", async () => {
      const res = await app.inject({
        method: 'GET',
        url: SDK_FLAGS_PATH,
        headers: { authorization: `Bearer ${stagingKey.key}` },
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.json()).toEqual({
        project: 'web',
        environment: 'staging',
        flags: [darkModeOff],
      } satisfies FlagSnapshotDto);
    });

    it("answers only the key's project", async () => {
      await createProject(app, cookie, 'mobile');
      await admin('POST', '/api/projects/mobile/flags', {
        key: 'search-v2',
        name: 'Search v2',
        type: 'boolean',
        enabledIn: ['staging'],
      });
      const mobileKey = (
        await admin('POST', '/api/projects/mobile/environments/staging/sdk-keys', {
          name: 'Mobile app',
        })
      ).json<SdkKeyDto>();

      const read = async (key: string) =>
        (
          await app.inject({
            method: 'GET',
            url: SDK_FLAGS_PATH,
            headers: { authorization: `Bearer ${key}` },
          })
        ).json<FlagSnapshotDto>();

      expect(await read(stagingKey.key)).toMatchObject({
        project: 'web',
        flags: [{ key: 'dark-mode' }],
      });
      expect(await read(mobileKey.key)).toMatchObject({
        project: 'mobile',
        flags: [{ key: 'search-v2', enabled: true }],
      });
    });

    it('answers 401 without a key', async () => {
      expect((await app.inject({ method: 'GET', url: SDK_FLAGS_PATH })).statusCode).toBe(401);
    });
  });

  describe(`GET ${SDK_STREAM_PATH}`, () => {
    it("opens with a snapshot of the key's environment, then sends its changes", async () => {
      const response = await openStream(stagingKey.key);
      const next = eventReader(response);

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/event-stream');
      expect(response.headers.get('x-accel-buffering')).toBe('no');
      expect(await next()).toEqual({
        event: 'snapshot',
        data: {
          project: 'web',
          environment: 'staging',
          flags: [darkModeOff],
        } satisfies FlagSnapshotDto,
      });

      await admin('PATCH', '/api/projects/web/flags/dark-mode', {
        environment: 'staging',
        enabled: true,
      });

      expect(await next()).toEqual({
        event: 'flag',
        data: { ...darkModeOff, enabled: true } satisfies FlagConfigDto,
      });
    });

    it('streams new flags, with their state in the environment', async () => {
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('POST', '/api/projects/web/flags', {
        key: 'search-v2',
        name: 'Search v2',
        type: 'boolean',
        enabledIn: ['production'],
      });

      expect(await next()).toMatchObject({
        event: 'flag',
        data: { key: 'search-v2', enabled: false },
      });
    });

    it('sends flag-removed when a flag is taken out of the environment', async () => {
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('DELETE', '/api/projects/web/flags/dark-mode/environments/staging');

      expect(await next()).toEqual({ event: 'flag-removed', data: { key: 'dark-mode' } });
    });

    it('ends when the key is revoked, and a reconnect answers 401', async () => {
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('DELETE', `/api/projects/web/environments/staging/sdk-keys/${stagingKey.id}`);

      await expect(next()).rejects.toThrow('The stream ended.');
      expect((await openStream(stagingKey.key)).status).toBe(401);
    });

    it('stays open when another key is revoked', async () => {
      const otherKey = await issueKey('staging');
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('DELETE', `/api/projects/web/environments/staging/sdk-keys/${otherKey.id}`);
      await admin('PATCH', '/api/projects/web/flags/dark-mode', {
        environment: 'staging',
        killed: true,
      });

      expect(await next()).toMatchObject({ event: 'flag', data: { killed: true } });
    });

    it("ends when the key's environment is deleted, and a reconnect answers 401", async () => {
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('DELETE', '/api/projects/web/environments/staging');

      await expect(next()).rejects.toThrow('The stream ended.');
      expect((await openStream(stagingKey.key)).status).toBe(401);
    });

    it("ends when the key's project is deleted, and a reconnect answers 401", async () => {
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('DELETE', '/api/projects/web');

      await expect(next()).rejects.toThrow('The stream ended.');
      expect((await openStream(stagingKey.key)).status).toBe(401);
    });

    it("sends nothing of another project's flags, even in an environment of the same key", async () => {
      await createProject(app, cookie, 'mobile');
      const next = eventReader(await openStream(stagingKey.key));
      await next();

      await admin('POST', '/api/projects/mobile/flags', {
        key: 'dark-mode',
        name: 'Dark mode',
        type: 'boolean',
        enabledIn: ['staging'],
      });
      await admin('DELETE', '/api/projects/mobile/flags/dark-mode/environments/staging');
      await admin('PATCH', '/api/projects/web/flags/dark-mode', {
        environment: 'staging',
        killed: true,
      });

      expect(await next()).toMatchObject({
        event: 'flag',
        data: { key: 'dark-mode', killed: true, enabled: false },
      });
    });

    it('answers 401 without a key', async () => {
      expect((await fetch(`${base}${SDK_STREAM_PATH}`)).status).toBe(401);
    });
  });
});
