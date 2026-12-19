import type { NestNodeApplication } from '@nestjs/platform-node';
import type { FlagConfigDto, FlagSnapshotDto } from '@switchyard/common';
import { eventReader, listenLocally } from './sse.js';
import { createTestApp, signIn } from './test-app.js';

describe('Flag stream (e2e)', () => {
  let app: NestNodeApplication;
  let base: string;
  let abort: AbortController;
  let cookie: string;

  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, headers: { cookie }, payload });

  const open = (environment: string) =>
    fetch(`${base}/api/environments/${environment}/stream`, {
      headers: { cookie },
      signal: abort.signal,
    });

  beforeEach(async () => {
    app = await createTestApp();
    base = await listenLocally(app);
    abort = new AbortController();
    cookie = await signIn(app);
    await send('POST', '/api/flags', {
      key: 'dark-mode',
      name: 'Dark mode',
      description: 'Only the admin sees this.',
      type: 'boolean',
      enabledIn: ['production'],
    });
  });

  afterEach(async () => {
    abort.abort();
    await app.close();
  });

  it('opens with a snapshot of the environment, without admin-only fields', async () => {
    const response = await open('production');
    const next = eventReader(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('x-accel-buffering')).toBe('no');

    const { event, data } = await next();
    expect(event).toBe('snapshot');
    expect(data).toEqual({
      environment: 'production',
      flags: [
        {
          key: 'dark-mode',
          type: 'boolean',
          values: [false, true],
          enabled: true,
          killed: false,
          strategy: { kind: 'everyone', serve: true },
          updatedAt: expect.any(String),
        },
      ],
    } satisfies FlagSnapshotDto);
  });

  it('sends a flag event when a flag changes', async () => {
    const next = eventReader(await open('production'));
    await next();

    await send('PATCH', '/api/flags/dark-mode', { environment: 'production', killed: true });

    const { event, data } = await next();
    expect(event).toBe('flag');
    expect(data).toMatchObject({ key: 'dark-mode', killed: true } satisfies Partial<FlagConfigDto>);
  });

  it('streams new flags, with their state in this environment', async () => {
    const next = eventReader(await open('staging'));
    await next();

    await send('POST', '/api/flags', {
      key: 'search-v2',
      name: 'Search v2',
      type: 'boolean',
      enabledIn: ['production'],
    });

    expect((await next()).data).toMatchObject({ key: 'search-v2', enabled: false });
  });

  it('answers 401 without a session', async () => {
    const response = await fetch(`${base}/api/environments/production/stream`);

    expect(response.status).toBe(401);
  });

  it('answers 404 for an environment that does not exist', async () => {
    const response = await open('qa');

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      message: 'There is no environment "qa".',
    });
  });
});
