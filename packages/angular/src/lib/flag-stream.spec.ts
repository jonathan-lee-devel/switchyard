import type { FlagConfigDto, FlagRemovedDto, FlagSnapshotDto } from '@jdevel/switchyard-common';
import { FakeServer, FakeTimers, flagConfig, settle, snapshot } from '../test-helpers/fakes';
import { FlagStream, IDLE_TIMEOUT_MS, type SwitchyardStatus, retryAfter } from './flag-stream';

const KEY = `sysdk_0123456789abcdef_${'k'.repeat(43)}`;
const URL = 'https://flags.example.com/api/sdk/v1/stream';

describe('FlagStream', () => {
  let server: FakeServer;
  let timers: FakeTimers;
  let stream: FlagStream;
  let snapshots: FlagSnapshotDto[];
  let flags: FlagConfigDto[];
  let removals: FlagRemovedDto[];
  let statuses: SwitchyardStatus[];

  beforeEach(() => {
    server = new FakeServer();
    timers = new FakeTimers();
    snapshots = [];
    flags = [];
    removals = [];
    statuses = [];
    stream = new FlagStream(
      // random() = 0.5 makes the jitter predictable: a wait is 3/4 of its base.
      { url: URL, sdkKey: KEY, fetch: server.fetch, timers, random: () => 0.5 },
      {
        snapshot: (value) => snapshots.push(value),
        flag: (value) => flags.push(value),
        removed: (value) => removals.push(value),
        status: (value) => statuses.push(value),
      },
    );
  });

  afterEach(() => stream.stop());

  it('asks for the stream with the SDK key, and never with cookies', async () => {
    server.stream();
    void stream.start();
    await settle();

    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]).toEqual({
      url: URL,
      init: expect.objectContaining({
        headers: { Authorization: `Bearer ${KEY}`, Accept: 'text/event-stream' },
        credentials: 'omit',
        cache: 'no-store',
      }),
    });
  });

  it('goes live with the snapshot, then passes on changes and removals', async () => {
    const open = server.stream();
    void stream.start();
    expect(statuses).toEqual(['connecting']);

    open.send('snapshot', snapshot(flagConfig('dark-mode')));
    await settle();
    expect(snapshots).toEqual([snapshot(flagConfig('dark-mode'))]);
    expect(statuses).toEqual(['connecting', 'live']);

    open.write(': keep-alive\n\n');
    open.send('flag', flagConfig('dark-mode', { killed: true }));
    open.send('flag-removed', { key: 'dark-mode' });
    await settle();
    expect(flags).toEqual([flagConfig('dark-mode', { killed: true })]);
    expect(removals).toEqual([{ key: 'dark-mode' }]);
  });

  it('ignores malformed events and ones it does not know', async () => {
    const open = server.stream();
    void stream.start();

    open.send('snapshot', '{not json');
    open.send('flag', { key: 'missing-everything' });
    open.send('something-new', { key: 'x' });
    open.send('flag', flagConfig('ok'));
    await settle();

    expect(snapshots).toEqual([]);
    expect(flags).toEqual([flagConfig('ok')]);
  });

  it('stops for good when the key is refused', async () => {
    server.status(401);
    const done = stream.start();
    await done;

    expect(statuses).toEqual(['connecting', 'unauthorized']);
    timers.advance(60_000);
    await settle();
    expect(server.requests).toHaveLength(1);
  });

  it('reconnects after a network error, waiting longer after each failure', async () => {
    server.networkError();
    server.networkError();
    void stream.start();
    await settle();
    expect(statuses).toEqual(['connecting', 'reconnecting']);

    // First wait: 1s base, so 750ms with this jitter.
    timers.advance(749);
    await settle();
    expect(server.requests).toHaveLength(1);
    timers.advance(1);
    await settle();
    expect(server.requests).toHaveLength(2);

    // Second wait: 2s base, so 1.5s.
    timers.advance(1_499);
    await settle();
    expect(server.requests).toHaveLength(2);
    const open = server.stream();
    timers.advance(1);
    await settle();
    expect(server.requests).toHaveLength(3);

    open.send('snapshot', snapshot());
    await settle();
    expect(statuses.at(-1)).toBe('live');
  });

  it('starts the wait over once a stream delivers its snapshot', async () => {
    server.networkError();
    void stream.start();
    await settle();
    timers.advance(750);
    const first = server.stream();
    await settle();
    first.send('snapshot', snapshot());
    await settle();

    first.close();
    await settle();
    expect(statuses.at(-1)).toBe('reconnecting');
    server.stream();
    timers.advance(750);
    await settle();
    expect(server.requests).toHaveLength(3);
  });

  it('retries server errors', async () => {
    server.status(502);
    void stream.start();
    await settle();
    server.stream();
    timers.advance(750);
    await settle();

    expect(server.requests).toHaveLength(2);
  });

  it("waits out a 429's Retry-After", async () => {
    server.status(429, { 'Retry-After': '5' });
    void stream.start();
    await settle();

    timers.advance(4_999);
    await settle();
    expect(server.requests).toHaveLength(1);
    server.stream();
    timers.advance(1);
    await settle();
    expect(server.requests).toHaveLength(2);
  });

  it('reconnects when a stream goes silent for too long', async () => {
    const open = server.stream();
    void stream.start();
    open.send('snapshot', snapshot());
    await settle();

    // Heartbeats keep it alive.
    timers.advance(IDLE_TIMEOUT_MS - 1);
    open.write(': keep-alive\n\n');
    await settle();
    timers.advance(IDLE_TIMEOUT_MS - 1);
    await settle();
    expect(open.closed).toBe(false);

    timers.advance(1);
    await settle();
    expect(open.closed).toBe(true);
    expect(statuses.at(-1)).toBe('reconnecting');
  });

  it('closes the stream and stops reconnecting when stopped', async () => {
    const open = server.stream();
    const done = stream.start();
    await settle();

    stream.stop();
    await done;

    expect(open.closed).toBe(true);
    expect(statuses.at(-1)).toBe('stopped');
    timers.advance(60_000);
    await settle();
    expect(server.requests).toHaveLength(1);
  });

  it('stops while waiting to reconnect', async () => {
    server.networkError();
    const done = stream.start();
    await settle();

    stream.stop();
    await done;

    expect(timers.count).toBe(0);
    expect(statuses.at(-1)).toBe('stopped');
  });
});

describe('retryAfter', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');

  it('reads seconds or an HTTP date', () => {
    expect(retryAfter('5', now)).toBe(5_000);
    expect(retryAfter('Sun, 20 Dec 2026 12:00:30 GMT', now)).toBe(30_000);
  });

  it('has nothing to say for a missing or unreadable header', () => {
    expect(retryAfter(null, now)).toBeUndefined();
    expect(retryAfter('soon', now)).toBeUndefined();
  });

  it('never waits a negative time', () => {
    expect(retryAfter('Sun, 20 Dec 2026 11:00:00 GMT', now)).toBe(0);
  });
});
