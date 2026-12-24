import type { NestNodeApplication } from '@nestjs/platform-node';
import type { UserAttributeDto } from '@jdevel/switchyard-common';
import { createProject, createTestApp, signIn } from './test-app.js';

const URL = '/api/projects/web/user-attributes';

describe('User attributes API (e2e)', () => {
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

  it('needs a signed-in admin', async () => {
    expect((await app.inject({ method: 'GET', url: URL })).statusCode).toBe(401);
  });

  it('creates, changes and deletes an attribute', async () => {
    const created = await request('POST', URL, { name: ' plan ', values: ['free', 'pro'] });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({
      name: 'plan',
      description: '',
      values: ['free', 'pro'],
    } satisfies UserAttributeDto);

    const changed = await request('PATCH', `${URL}/plan`, { description: 'Plan', values: [] });
    expect(changed.statusCode).toBe(200);
    expect((await request('GET', URL)).json<UserAttributeDto[]>()).toEqual([
      { name: 'userId', description: 'A stable ID for each user', values: [] },
      { name: 'plan', description: 'Plan', values: [] },
    ]);

    expect((await request('DELETE', `${URL}/plan`)).statusCode).toBe(204);
    expect((await request('DELETE', `${URL}/plan`)).statusCode).toBe(404);
  });

  it('takes a namespaced claim, slashes and all, as a name', async () => {
    const name = 'https://example.com/plan';
    await request('POST', URL, { name });

    const deleted = await request('DELETE', `${URL}/${encodeURIComponent(name)}`);

    expect(deleted.statusCode).toBe(204);
  });

  it('answers 400 for an invalid body, and 409 for a taken name', async () => {
    const answers = await Promise.all([
      request('POST', URL, { name: ' ' }),
      request('POST', URL, { name: '..' }),
      request('POST', URL, { name: 'plan', values: ['pro', 'pro'] }),
      request('PATCH', `${URL}/userId`, { name: 'sub', description: '', values: [] }),
    ]);
    expect(answers.map((res) => res.statusCode)).toEqual([400, 400, 400, 400]);

    expect((await request('POST', URL, { name: 'userId' })).statusCode).toBe(409);
  });

  it('keeps flags to the attributes listed, and an attribute while a flag uses it', async () => {
    await request('POST', '/api/projects/web/flags', {
      key: 'dark-mode',
      name: 'Dark mode',
      type: 'boolean',
    });
    const target = () =>
      request('PATCH', '/api/projects/web/flags/dark-mode', {
        environment: 'production',
        strategy: {
          kind: 'targeting',
          rules: [{ attribute: 'plan', operator: 'is-one-of', values: ['pro'], serve: true }],
          fallthrough: false,
        },
      });

    const refused = await target();
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({
      message: 'The project has no user attribute "plan". Add it under User attributes first.',
    });

    await request('POST', URL, { name: 'plan' });
    expect((await target()).statusCode).toBe(200);
    expect((await request('DELETE', `${URL}/plan`)).statusCode).toBe(409);
  });
});
