import type { NestNodeApplication } from '@nestjs/platform-node';
import { SDK_KEY_PATTERN, type SdkKeyDto } from '@jdevel/switchyard-common';
import { createProject, createTestApp, signIn } from './test-app.js';

describe('SDK keys API (e2e)', () => {
  let app: NestNodeApplication;
  let cookie: string;

  const request = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

  beforeEach(async () => {
    app = await createTestApp();
    cookie = await signIn(app);
    await createProject(app, cookie);
  });

  afterEach(async () => {
    await app.close();
  });

  it('issues, lists and revokes keys of an environment', async () => {
    const created = await request('POST', '/api/projects/web/environments/staging/sdk-keys', {
      name: '  Web app ',
    });
    expect(created.statusCode).toBe(201);
    const key = created.json<SdkKeyDto>();
    expect(key).toMatchObject({
      project: 'web',
      environment: 'staging',
      name: 'Web app',
      lastUsedAt: null,
    });
    expect(key.key).toMatch(SDK_KEY_PATTERN);

    const listed = await request('GET', '/api/projects/web/environments/staging/sdk-keys');
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual([key]);

    const url = `/api/projects/web/environments/staging/sdk-keys/${key.id}`;
    expect((await request('DELETE', url)).statusCode).toBe(204);
    expect((await request('DELETE', url)).statusCode).toBe(404);
    expect(
      (await request('GET', '/api/projects/web/environments/staging/sdk-keys')).json(),
    ).toEqual([]);
  });

  it('answers 404 for an environment that does not exist', async () => {
    const created = await request('POST', '/api/projects/web/environments/qa/sdk-keys', {
      name: 'Web app',
    });
    expect(created.statusCode).toBe(404);
    expect(created.json()).toMatchObject({ message: 'The project "web" has no environment "qa".' });

    expect((await request('GET', '/api/projects/web/environments/qa/sdk-keys')).statusCode).toBe(
      404,
    );
  });

  it('answers 400 for a missing name, an unknown field or a malformed id', async () => {
    const noName = await request('POST', '/api/projects/web/environments/staging/sdk-keys', {
      name: ' ',
    });
    const extra = await request('POST', '/api/projects/web/environments/staging/sdk-keys', {
      name: 'Web app',
      key: 'sysdk_chosen',
    });
    const badId = await request(
      'DELETE',
      '/api/projects/web/environments/staging/sdk-keys/not-an-id',
    );

    expect([noName.statusCode, extra.statusCode, badId.statusCode]).toEqual([400, 400, 400]);
  });

  it('answers 401 without a session', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/projects/web/environments/staging/sdk-keys',
    });

    expect(res.statusCode).toBe(401);
  });
});
