import type { NestNodeApplication } from '@nestjs/platform-node';
import type { EnvironmentDto, FlagDto, ProjectDto } from '@jdevel/switchyard-common';
import { createTestApp, signIn } from './test-app.js';

describe('Projects API (e2e)', () => {
  let app: NestNodeApplication;
  let cookie: string;

  const request = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

  beforeEach(async () => {
    app = await createTestApp();
    cookie = await signIn(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it('starts with no projects', async () => {
    const res = await request('GET', '/api/projects');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it('creates a project with the default environments, renames it and deletes it', async () => {
    const created = await request('POST', '/api/projects', { key: 'web', name: ' Web ' });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({
      key: 'web',
      name: 'Web',
      createdAt: expect.any(String),
      environments: [
        { key: 'development', name: 'Development', production: false },
        { key: 'staging', name: 'Staging', production: false },
        { key: 'production', name: 'Production', production: true },
      ],
      flagCount: 0,
      sdkKeyCount: 0,
    } satisfies ProjectDto);
    expect(
      (await request('GET', '/api/projects/web/environments'))
        .json<EnvironmentDto[]>()
        .map((env) => env.key),
    ).toEqual(['development', 'staging', 'production']);

    const renamed = await request('PATCH', '/api/projects/web', { name: 'Storefront' });
    expect(renamed.statusCode).toBe(200);
    expect((await request('GET', '/api/projects/web')).json()).toMatchObject({
      name: 'Storefront',
    });
    expect((await request('GET', '/api/projects')).json<ProjectDto[]>()).toHaveLength(1);

    expect((await request('DELETE', '/api/projects/web')).statusCode).toBe(204);
    expect((await request('DELETE', '/api/projects/web')).statusCode).toBe(404);
    expect((await request('GET', '/api/projects')).json()).toEqual([]);
  });

  it('answers 400 for an invalid key or name, or an attempt to change the key', async () => {
    const answers = await Promise.all([
      request('POST', '/api/projects', { key: 'Web App', name: 'Web' }),
      request('POST', '/api/projects', { key: 'web', name: ' ' }),
      request('POST', '/api/projects', { key: 'web', name: 'Web', extra: true }),
    ]);
    await request('POST', '/api/projects', { key: 'web', name: 'Web' });
    const rekey = await request('PATCH', '/api/projects/web', { key: 'shop', name: 'Shop' });

    expect([...answers, rekey].map((res) => res.statusCode)).toEqual([400, 400, 400, 400]);
  });

  it('answers 409 for a taken key', async () => {
    await request('POST', '/api/projects', { key: 'web', name: 'Web' });

    const taken = await request('POST', '/api/projects', { key: 'web', name: 'Other' });

    expect(taken.statusCode).toBe(409);
  });

  it('answers 404 for every route under a project that does not exist', async () => {
    const answers = await Promise.all([
      request('GET', '/api/projects/nope'),
      request('PATCH', '/api/projects/nope', { name: 'Nope' }),
      request('GET', '/api/projects/nope/environments'),
      request('GET', '/api/projects/nope/flags'),
      request('POST', '/api/projects/nope/flags', {
        key: 'dark-mode',
        name: 'Dark mode',
        type: 'boolean',
      }),
      request('GET', '/api/projects/nope/environments/staging/sdk-keys'),
    ]);

    expect(answers.map((res) => res.statusCode)).toEqual([404, 404, 404, 404, 404, 404]);
    expect(answers[3]?.json()).toMatchObject({ message: 'There is no project "nope".' });
  });

  it("keeps each project's flags apart, under the same key", async () => {
    await request('POST', '/api/projects', { key: 'web', name: 'Web' });
    await request('POST', '/api/projects', { key: 'mobile', name: 'Mobile' });
    const darkMode = { key: 'dark-mode', name: 'Dark mode', type: 'boolean' };

    expect(
      (await request('POST', '/api/projects/web/flags', { ...darkMode, enabledIn: ['staging'] }))
        .statusCode,
    ).toBe(201);
    expect((await request('POST', '/api/projects/mobile/flags', darkMode)).statusCode).toBe(201);

    const web = (await request('GET', '/api/projects/web/flags/dark-mode')).json<FlagDto>();
    const mobile = (await request('GET', '/api/projects/mobile/flags/dark-mode')).json<FlagDto>();
    expect(web.environments['staging']?.enabled).toBe(true);
    expect(mobile.environments['staging']?.enabled).toBe(false);
    expect((await request('GET', '/api/projects')).json<ProjectDto[]>()).toEqual([
      expect.objectContaining({ key: 'mobile', flagCount: 1 }),
      expect.objectContaining({ key: 'web', flagCount: 1 }),
    ]);
  });

  it('answers 401 without a session', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/projects' })).statusCode).toBe(401);
  });
});
