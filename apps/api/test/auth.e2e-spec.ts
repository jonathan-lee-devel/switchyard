import type { NestNodeApplication } from '@nestjs/platform-node';
import type { UserDto } from '@jdevel/switchyard-common';
import { TEST_ADMIN } from './test-admin.js';
import { createTestApp, sessionCookie, signIn } from './test-app.js';

describe('Authentication (e2e)', () => {
  let app: NestNodeApplication;

  const signInWith = (payload: object, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/api/auth/sign-in', payload, headers });

  const get = (url: string, cookie?: string) =>
    app.inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers 401 on every route but the public ones without a session', async () => {
    const urls = ['/api/projects', '/api/projects/web/environments', '/api/auth/me'];
    const answers = await Promise.all(urls.map(async (url) => [url, (await get(url)).statusCode]));
    expect(answers).toEqual(urls.map((url) => [url, 401]));
    expect(
      (await app.inject({ method: 'POST', url: '/api/projects', payload: {} })).statusCode,
    ).toBe(401);
    expect((await get('/api/health')).statusCode).toBe(200);
  });

  it('signs the first admin in with a session cookie', async () => {
    const res = await signInWith(TEST_ADMIN);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: expect.any(String), email: TEST_ADMIN.email });
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/^__Host-sid=/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toMatch(/SameSite=Lax/i);

    const cookie = sessionCookie(res.headers['set-cookie']);
    expect((await get('/api/auth/me', cookie)).json()).toEqual(res.json<UserDto>());
    expect((await get('/api/projects', cookie)).statusCode).toBe(200);
  });

  it('ignores the case of the email', async () => {
    const res = await signInWith({ ...TEST_ADMIN, email: '  Admin@Example.COM ' });

    expect(res.statusCode).toBe(200);
  });

  it('answers 401 for a wrong password or an unknown email, alike', async () => {
    const wrongPassword = await signInWith({ ...TEST_ADMIN, password: 'not the password' });
    const unknownEmail = await signInWith({ ...TEST_ADMIN, email: 'someone@example.com' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({ message: 'Wrong email or password.' });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('answers 400 for a body without credentials', async () => {
    expect((await signInWith({ email: TEST_ADMIN.email })).statusCode).toBe(400);
  });

  it("refuses a sign-in posted from another site's page", async () => {
    const res = await signInWith(TEST_ADMIN, {
      origin: 'https://attacker.example',
      'sec-fetch-site': 'cross-site',
    });

    expect(res.statusCode).toBe(403);
  });

  it('signs out: the cookie is cleared and the session ends', async () => {
    const cookie = await signIn(app);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie },
    });

    expect(res.statusCode).toBe(204);
    expect(String(res.headers['set-cookie'])).toMatch(/^__Host-sid=;/);
    expect((await get('/api/auth/me', cookie)).statusCode).toBe(401);
  });

  it('signs out without a session too', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-out' })).statusCode).toBe(204);
  });
});
