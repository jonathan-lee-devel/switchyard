import { ApplicationRef, PLATFORM_ID, REQUEST, TransferState } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MockInstance } from 'vitest';
import { FakeServer, FakeTimers, flagConfig, settle, snapshot } from '../test-helpers/fakes';
import type { SwitchyardConfig } from './config';
import { provideSwitchyard } from './provide-switchyard';
import { SERVER_CACHE_MS, clearServerFlags } from './server-flags';
import { SERVER_FLAGS, Switchyard } from './switchyard';
import { SWITCHYARD_CLOCK, SWITCHYARD_FETCH, SWITCHYARD_TIMERS } from './tokens';

const KEY = `sysdk_0123456789abcdef_${'k'.repeat(43)}`;

describe('Switchyard in server-side rendering', () => {
  let server: FakeServer;
  let timers: FakeTimers;

  beforeEach(() => {
    server = new FakeServer();
    timers = new FakeTimers();
    clearServerFlags();
  });

  afterEach(() => TestBed.resetTestingModule());

  function render(
    config: Partial<SwitchyardConfig> = {},
    platform = 'server',
    request: Request | null = new Request('https://app.example.com/'),
  ): { sy: Switchyard; transfer: TransferState } {
    TestBed.configureTestingModule({
      providers: [
        provideSwitchyard({
          sdkKey: KEY,
          baseUrl: 'https://flags.example.com',
          context: { userId: 'user-1' },
          ...config,
        }),
        { provide: SWITCHYARD_FETCH, useValue: server.fetch },
        { provide: SWITCHYARD_TIMERS, useValue: timers },
        { provide: SWITCHYARD_CLOCK, useValue: () => timers.now },
        { provide: PLATFORM_ID, useValue: platform },
        { provide: REQUEST, useValue: request },
      ],
    });
    return { sy: TestBed.inject(Switchyard), transfer: TestBed.inject(TransferState) };
  }

  describe('on the server', () => {
    it('renders with the flags it fetches, holding the render until they arrive', async () => {
      const { sy, transfer } = render();
      let stable = false;
      void TestBed.inject(ApplicationRef)
        .whenStable()
        .then(() => {
          stable = true;
          return stable;
        });
      await settle();
      expect(stable).toBe(false);
      expect(sy.flag('dark-mode')()).toBe(false);

      server.json(snapshot(flagConfig('dark-mode')));
      await settle();

      expect(stable).toBe(true);
      expect(sy.flag('dark-mode')()).toBe(true);
      expect(sy.ready()).toBe(true);
      expect(sy.status()).toBe('stopped');
      expect(transfer.get(SERVER_FLAGS, null)).toEqual(snapshot(flagConfig('dark-mode')));
    });

    it('asks for the flags once, with the SDK key, from the server’s base URL', async () => {
      server.json(snapshot());
      render({ serverBaseUrl: 'http://api.internal:3000/' });
      await settle();

      expect(server.requests).toEqual([
        {
          url: 'http://api.internal:3000/api/sdk/v1/flags',
          init: expect.objectContaining({
            headers: { Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
          }),
        },
      ]);
    });

    it('renders with defaults once the timeout passes', async () => {
      const { sy, transfer } = render({ serverTimeoutMs: 300 });
      const ready = sy.whenReady();

      timers.advance(300);

      await expect(ready).resolves.toBe(false);
      expect(sy.flag('dark-mode', true)()).toBe(true);
      expect(transfer.hasKey(SERVER_FLAGS)).toBe(false);
    });

    it.each([
      ['an error', () => server.status(500)],
      ['a refused key', () => server.status(401)],
      ['a network failure', () => server.networkError()],
      ['an answer that is not flags', () => server.json({ nope: true })],
    ])('renders with defaults after %s', async (_case, answer) => {
      answer();
      const { sy } = render();

      await expect(sy.whenReady()).resolves.toBe(false);
      expect(sy.flag('dark-mode')()).toBe(false);
    });

    it('renders defaults without asking when there is no request: a build, or prerendering', async () => {
      const { sy } = render({}, 'server', null);

      await expect(sy.whenReady()).resolves.toBe(false);
      expect(server.requests).toHaveLength(0);
      expect(sy.flag('dark-mode', true)()).toBe(true);
    });

    it('does not ask when told not to wait', async () => {
      const { sy } = render({ serverTimeoutMs: 0 });

      await expect(sy.whenReady()).resolves.toBe(false);
      expect(server.requests).toHaveLength(0);
    });

    it('warns, and does not ask, without an absolute URL for the API', async () => {
      const warn: MockInstance<typeof console.warn> = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      const { sy } = render({ baseUrl: '' });

      await expect(sy.whenReady()).resolves.toBe(false);
      expect(server.requests).toHaveLength(0);
      expect(warn).toHaveBeenCalledWith(
        'Switchyard: the server renders with default flags, as it has no absolute URL for the API. Set serverBaseUrl (or an absolute baseUrl) in provideSwitchyard().',
      );
      warn.mockRestore();
    });

    it('shares one request between renders, for a few seconds', async () => {
      server.json(snapshot(flagConfig('dark-mode')));
      await render().sy.whenReady();
      TestBed.resetTestingModule();

      timers.advance(SERVER_CACHE_MS - 1);
      const second = render().sy;
      await expect(second.whenReady()).resolves.toBe(true);
      expect(second.flag('dark-mode')()).toBe(true);
      expect(server.requests).toHaveLength(1);
      TestBed.resetTestingModule();

      timers.advance(1);
      server.json(snapshot());
      await render().sy.whenReady();
      expect(server.requests).toHaveLength(2);
    });

    it('asks again after a failure', async () => {
      server.status(500);
      await render().sy.whenReady();
      TestBed.resetTestingModule();

      server.json(snapshot());
      await expect(render().sy.whenReady()).resolves.toBe(true);
      expect(server.requests).toHaveLength(2);
    });
  });

  describe('in the browser after a server render', () => {
    it('starts from the server’s flags, then follows the stream', async () => {
      const open = server.stream();
      const rendered = new TransferState();
      rendered.set(SERVER_FLAGS, snapshot(flagConfig('dark-mode')));
      TestBed.overrideProvider(TransferState, { useValue: rendered });
      const { sy, transfer } = render({}, 'browser');

      expect(sy.ready()).toBe(true);
      expect(sy.status()).toBe('connecting');
      expect(sy.flag('dark-mode')()).toBe(true);
      expect(transfer.hasKey(SERVER_FLAGS)).toBe(false);

      open.send('snapshot', snapshot(flagConfig('dark-mode', { enabled: false })));
      await settle();
      expect(sy.flag('dark-mode')()).toBe(false);
      expect(sy.status()).toBe('live');
    });

    it('waits for the stream when the server sent no flags', () => {
      server.stream();
      const { sy } = render({}, 'browser');

      expect(sy.ready()).toBe(false);
    });
  });
});
