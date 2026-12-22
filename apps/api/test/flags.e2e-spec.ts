import type { NestNodeApplication } from '@nestjs/platform-node';
import type { CreateFlagDto, EnvironmentDto, FlagDto } from '@jdevel/switchyard-common';
import { createProject, createTestApp, signIn } from './test-app.js';

const darkMode: CreateFlagDto = {
  key: 'dark-mode',
  name: 'Dark mode',
  description: '',
  type: 'boolean',
  enabledIn: ['development'],
};

describe('Flags API (e2e)', () => {
  let app: NestNodeApplication;
  let cookie: string;

  const request = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

  beforeEach(async () => {
    app = await createTestApp();
    cookie = await signIn(app);
    await createProject(app, cookie);
  });

  afterEach(async () => {
    await app.close();
  });

  it("GET /api/projects/web/environments lists the project's environments in order", async () => {
    const res = await request('GET', '/api/projects/web/environments');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { key: 'development', name: 'Development', production: false },
      { key: 'staging', name: 'Staging', production: false },
      { key: 'production', name: 'Production', production: true },
    ] satisfies EnvironmentDto[]);
  });

  it('creates an environment copied from another, and deletes it', async () => {
    await request('POST', '/api/projects/web/flags', darkMode);

    const created = await request('POST', '/api/projects/web/environments', {
      key: 'qa',
      name: 'QA',
      production: false,
      copyFrom: 'development',
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({ key: 'qa', name: 'QA', production: false });
    const flag = (await request('GET', '/api/projects/web/flags/dark-mode')).json<FlagDto>();
    expect(flag.environments['qa']?.enabled).toBe(true);

    expect((await request('DELETE', '/api/projects/web/environments/qa')).statusCode).toBe(204);
    expect((await request('DELETE', '/api/projects/web/environments/qa')).statusCode).toBe(404);
    expect(
      (await request('GET', '/api/projects/web/environments')).json<EnvironmentDto[]>(),
    ).toHaveLength(3);
  });

  it('creates an environment with no flags unless it copies one', async () => {
    await request('POST', '/api/projects/web/flags', darkMode);

    await request('POST', '/api/projects/web/environments', {
      key: 'qa',
      name: 'QA',
      production: false,
    });

    const flag = (await request('GET', '/api/projects/web/flags/dark-mode')).json<FlagDto>();
    expect(Object.keys(flag.environments)).toEqual(['development', 'staging', 'production']);
  });

  it('removes a flag from one environment, then deletes it with the last', async () => {
    await request('POST', '/api/projects/web/flags', darkMode);

    const removed = await request(
      'DELETE',
      '/api/projects/web/flags/dark-mode/environments/staging',
    );
    expect(removed.statusCode).toBe(204);
    const flag = (await request('GET', '/api/projects/web/flags/dark-mode')).json<FlagDto>();
    expect(Object.keys(flag.environments)).toEqual(['development', 'production']);
    expect(
      (await request('DELETE', '/api/projects/web/flags/dark-mode/environments/staging'))
        .statusCode,
    ).toBe(404);

    await request('DELETE', '/api/projects/web/flags/dark-mode/environments/development');
    await request('DELETE', '/api/projects/web/flags/dark-mode/environments/production');
    expect((await request('GET', '/api/projects/web/flags/dark-mode')).statusCode).toBe(404);
  });

  it('answers 400 for an invalid environment key and 409 for a taken one', async () => {
    const invalid = await request('POST', '/api/projects/web/environments', {
      key: 'QA env',
      name: 'QA',
    });
    expect(invalid.statusCode).toBe(400);

    const taken = await request('POST', '/api/projects/web/environments', {
      key: 'staging',
      name: 'Staging',
    });
    expect(taken.statusCode).toBe(409);
  });

  it('creates, lists, reads and changes a flag', async () => {
    const created = await request('POST', '/api/projects/web/flags', darkMode);
    expect(created.statusCode).toBe(201);
    expect(created.json<FlagDto>().environments['development']?.enabled).toBe(true);

    expect(
      (await request('GET', '/api/projects/web/flags')).json<FlagDto[]>().map((f) => f.key),
    ).toEqual(['dark-mode']);

    const patched = await request('PATCH', '/api/projects/web/flags/dark-mode', {
      environment: 'production',
      killed: true,
    });
    expect(patched.statusCode).toBe(200);

    const read = await request('GET', '/api/projects/web/flags/dark-mode');
    expect(read.json<FlagDto>().environments['production']?.killedAt).toEqual(expect.any(String));
  });

  it('answers 400 with the reasons when a body does not validate', async () => {
    const res = await request('POST', '/api/projects/web/flags', {
      key: 'Dark Mode',
      type: 'boolean',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string[] }>().message).toEqual(
      expect.arrayContaining([
        'key: Keys use lowercase letters, digits and dashes, starting with a letter.',
        expect.stringMatching(/^name: /),
      ]),
    );
  });

  it('answers 409 for a taken key and 404 for an unknown one', async () => {
    await request('POST', '/api/projects/web/flags', darkMode);

    expect((await request('POST', '/api/projects/web/flags', darkMode)).statusCode).toBe(409);
    expect((await request('GET', '/api/projects/web/flags/nope')).json()).toMatchObject({
      statusCode: 404,
      message: 'There is no flag with the key "nope".',
    });
  });

  it('answers 400 for a strategy the flag cannot serve', async () => {
    await request('POST', '/api/projects/web/flags', darkMode);

    const res = await request('PATCH', '/api/projects/web/flags/dark-mode', {
      environment: 'production',
      strategy: { kind: 'everyone', serve: 'yes' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toBe('The flag has no value "yes".');
  });
});
