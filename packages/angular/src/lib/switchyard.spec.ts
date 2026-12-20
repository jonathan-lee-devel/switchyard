import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { FlagConfigDto } from '@switchyard/common';
import { FakeServer, FakeTimers, flagConfig, settle, snapshot } from '../test-helpers/fakes';
import { provideSwitchyard } from './provide-switchyard';
import { SWITCHYARD_CLOCK, SWITCHYARD_FETCH, SWITCHYARD_TIMERS, Switchyard } from './switchyard';

const KEY = `sysdk_0123456789abcdef_${'k'.repeat(43)}`;
const HOUR = 3_600_000;

describe('Switchyard', () => {
  let server: FakeServer;
  let timers: FakeTimers;

  beforeEach(() => {
    server = new FakeServer();
    timers = new FakeTimers();
  });

  function setUp({
    platform = 'browser',
    baseUrl = 'https://flags.example.com/',
  } = {}): Switchyard {
    TestBed.configureTestingModule({
      providers: [
        provideSwitchyard({ sdkKey: KEY, baseUrl, context: { userId: 'user-1' } }),
        { provide: SWITCHYARD_FETCH, useValue: server.fetch },
        { provide: SWITCHYARD_TIMERS, useValue: timers },
        { provide: SWITCHYARD_CLOCK, useValue: () => timers.now },
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    return TestBed.inject(Switchyard);
  }

  /** Opens the stream and sends `flags` as its snapshot. */
  async function connect(...flags: FlagConfigDto[]) {
    const open = server.stream();
    const sy = setUp();
    open.send('snapshot', snapshot(...flags));
    await settle();
    return { sy, open };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('connects as the app starts, to the stream under the base URL', async () => {
    setUp();
    await settle();

    expect(server.requests.map((request) => request.url)).toEqual([
      'https://flags.example.com/api/sdk/v1/stream',
    ]);
  });

  it('reads the stream from the app’s own origin without a base URL', async () => {
    setUp({ baseUrl: '' });
    await settle();

    expect(server.requests[0]?.url).toBe('/api/sdk/v1/stream');
  });

  it('holds defaults until flags load, then serves them', async () => {
    const open = server.stream();
    const sy = setUp();
    const darkMode = sy.flag('dark-mode');
    expect(sy.status()).toBe('connecting');
    expect(sy.ready()).toBe(false);
    expect(darkMode()).toBe(false);
    expect(sy.flag('dark-mode', true)()).toBe(true);

    open.send('snapshot', snapshot(flagConfig('dark-mode')));
    await settle();

    expect(sy.status()).toBe('live');
    expect(sy.ready()).toBe(true);
    expect(darkMode()).toBe(true);
  });

  it('follows a change the moment it streams in', async () => {
    const { sy, open } = await connect(flagConfig('dark-mode'));
    const darkMode = sy.flag('dark-mode');

    open.send(
      'flag',
      flagConfig('dark-mode', { killed: true, updatedAt: '2026-12-20T12:00:00.000Z' }),
    );
    await settle();
    expect(darkMode()).toBe(false);

    open.send('flag-removed', { key: 'dark-mode' });
    await settle();
    expect(sy.flag('dark-mode', true)()).toBe(true);
    expect(sy.evaluation('dark-mode')()).toBeNull();
  });

  it('serves a variant, or its default when the flag is missing or not a variant flag', async () => {
    const { sy } = await connect(
      flagConfig('cta-copy', {
        type: 'variants',
        values: ['control', 'b'],
        strategy: { kind: 'everyone', serve: 'b' },
      }),
      flagConfig('dark-mode'),
    );

    expect(sy.variant('cta-copy')()).toBe('b');
    expect(sy.variant('missing')()).toBeUndefined();
    expect(sy.variant('missing', 'control')()).toBe('control');
    expect(sy.variant('dark-mode', 'control')()).toBe('control');
    expect(sy.flag('cta-copy')()).toBe(false);
  });

  it('evaluates for the user it identifies, without asking the API', async () => {
    const { sy } = await connect(
      flagConfig('bulk-edit', {
        strategy: {
          kind: 'targeting',
          fallthrough: false,
          rules: [
            { attribute: 'plan', operator: 'is-one-of', values: ['enterprise'], serve: true },
          ],
        },
      }),
    );
    const bulkEdit = sy.flag('bulk-edit');
    expect(bulkEdit()).toBe(false);

    sy.identify({ userId: 'user-1', plan: 'enterprise' });

    expect(sy.context()).toEqual({ userId: 'user-1', plan: 'enterprise' });
    expect(bulkEdit()).toBe(true);
    expect(sy.evaluation('bulk-edit')()?.reason).toEqual({ kind: 'targeting', rule: 0 });
    expect(server.requests).toHaveLength(1);
  });

  it('moves to a rollout’s next step when it is due, with no word from the API', async () => {
    const start = Date.parse('2026-12-20T12:00:00.000Z');
    const { sy } = await connect(
      flagConfig('checkout-v2', {
        strategy: {
          kind: 'rollout',
          serve: true,
          bucketBy: 'userId',
          pausedAt: null,
          steps: [
            { percentage: 1, startsAt: new Date(start - HOUR).toISOString() },
            { percentage: 100, startsAt: new Date(start + 2 * HOUR).toISOString() },
          ],
        },
      }),
    );
    // user-1 is in bucket 3157 for checkout-v2: out at 1%, in at 100%.
    const checkout = sy.flag('checkout-v2');
    expect(checkout()).toBe(false);

    timers.advance(2 * HOUR - 1);
    expect(checkout()).toBe(false);
    timers.advance(1);
    expect(checkout()).toBe(true);
  });

  it('hands out one signal per question', async () => {
    const { sy } = await connect();

    expect(sy.flag('a')).toBe(sy.flag('a'));
    expect(sy.flag('a')).not.toBe(sy.flag('a', true));
    expect(sy.variant('a')).toBe(sy.variant('a'));
    expect(sy.variant('a')).not.toBe(sy.variant('a', ''));
    expect(sy.evaluation('a')).toBe(sy.evaluation('a'));
  });

  it('keeps the last flags when the key is refused', async () => {
    const { sy, open } = await connect(flagConfig('dark-mode'));
    server.status(401);

    open.close();
    await settle();
    timers.advance(1_000);
    await settle();

    expect(sy.status()).toBe('unauthorized');
    expect(sy.flag('dark-mode')()).toBe(true);
  });

  it('closes the stream when the app is destroyed', async () => {
    const { sy, open } = await connect();

    TestBed.resetTestingModule();
    await settle();

    expect(open.closed).toBe(true);
    expect(sy.status()).toBe('stopped');
    expect(timers.count).toBe(0);
  });

  it('does not connect on the server, where flags hold their defaults', async () => {
    const sy = setUp({ platform: 'server' });
    await settle();

    expect(server.requests).toHaveLength(0);
    expect(sy.status()).toBe('stopped');
    expect(sy.flag('dark-mode', true)()).toBe(true);
  });
});
