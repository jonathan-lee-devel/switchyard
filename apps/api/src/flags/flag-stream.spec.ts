import type { MessageEvent } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { FlagDto, FlagSnapshotDto } from '@jdevel/switchyard-common';
import { type Observable, Subject } from 'rxjs';
import { type EnvironmentRef, EnvironmentsService } from '../environments/environments.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { FlagEvents } from './flag-events.js';
import { FlagStream, HEARTBEAT_MS } from './flag-stream.js';
import { FlagsService } from './flags.service.js';

function flag(key: string, enabled: boolean): FlagDto {
  return {
    key,
    name: key,
    description: '',
    type: 'boolean',
    values: [false, true],
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
    environments: {
      production: { enabled, killedAt: null, strategy: { kind: 'everyone', serve: true } },
    },
  };
}

const emptySnapshot: FlagSnapshotDto = { project: 'web', environment: 'production', flags: [] };

describe('FlagStream', () => {
  let events: FlagEvents;
  let removed: Subject<EnvironmentRef>;
  let projectRemoved: Subject<string>;
  let snapshot: { resolve: (value: FlagSnapshotDto) => void; reject: (error: Error) => void };
  let stream: FlagStream;

  beforeEach(async () => {
    removed = new Subject<EnvironmentRef>();
    projectRemoved = new Subject<string>();
    const moduleRef = await Test.createTestingModule({
      providers: [
        FlagStream,
        FlagEvents,
        {
          provide: FlagsService,
          useValue: {
            // The snapshot loads when the test says, so changes can arrive meanwhile.
            snapshot: () =>
              new Promise<FlagSnapshotDto>((resolve, reject) => {
                snapshot = { resolve, reject };
              }),
          } satisfies Pick<FlagsService, 'snapshot'>,
        },
        {
          provide: EnvironmentsService,
          useValue: { removed$: removed.asObservable() } satisfies Pick<
            EnvironmentsService,
            'removed$'
          >,
        },
        {
          provide: ProjectsService,
          useValue: { removed$: projectRemoved.asObservable() } satisfies Pick<
            ProjectsService,
            'removed$'
          >,
        },
      ],
    }).compile();
    stream = moduleRef.get(FlagStream);
    events = moduleRef.get(FlagEvents);
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  function subscribe(until$?: Observable<unknown>) {
    const received: MessageEvent[] = [];
    let completed = false;
    let failed: unknown;
    const subscription = stream.forEnvironment('web', 'production', until$).subscribe({
      next: (event) => received.push(event),
      complete: () => {
        completed = true;
      },
      error: (error: unknown) => {
        failed = error;
      },
    });
    return { received, subscription, completed: () => completed, failed: () => failed };
  }

  it('holds a change made while the snapshot loads, and sends it after', async () => {
    const { received } = subscribe();

    events.publish('web', flag('dark-mode', true));
    expect(received).toEqual([]);

    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(2));

    expect(received).toEqual([
      { type: 'snapshot', data: emptySnapshot },
      { type: 'flag', data: expect.objectContaining({ key: 'dark-mode', enabled: true }) },
    ]);
  });

  it('sends a removal from its environment, in order with the changes it holds', async () => {
    const { received } = subscribe();

    events.publish('web', flag('dark-mode', true));
    events.publishRemoval({ project: 'web', key: 'dark-mode', environment: 'production' });
    events.publishRemoval({ project: 'web', key: 'dark-mode', environment: 'staging' });
    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(3));

    events.publishRemoval({ project: 'web', key: 'search', environment: 'production' });

    expect(received).toEqual([
      { type: 'snapshot', data: emptySnapshot },
      { type: 'flag', data: expect.objectContaining({ key: 'dark-mode' }) },
      { type: 'flag-removed', data: { key: 'dark-mode' } },
      { type: 'flag-removed', data: { key: 'search' } },
    ]);
  });

  it("skips another project's changes and removals in an environment of the same key", async () => {
    const { received } = subscribe();
    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(1));

    events.publish('mobile', flag('dark-mode', true));
    events.publishRemoval({ project: 'mobile', key: 'dark-mode', environment: 'production' });

    expect(received).toHaveLength(1);
  });

  it('skips a change to a flag with no state in the environment', async () => {
    const { received } = subscribe();
    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(1));

    events.publish('web', { ...flag('elsewhere', true), environments: {} });

    expect(received).toHaveLength(1);
  });

  it('sends a keep-alive comment every heartbeat, and stops when the client leaves', async () => {
    const { received, subscription } = subscribe();
    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(1));

    vi.advanceTimersByTime(HEARTBEAT_MS);
    expect(received.at(-1)).toEqual({ comment: 'keep-alive' });

    subscription.unsubscribe();
    events.publish('web', flag('dark-mode', true));
    vi.advanceTimersByTime(HEARTBEAT_MS * 2);

    expect(received).toHaveLength(2);
  });

  it('ends when its environment is deleted, and only then', () => {
    const { completed } = subscribe();

    removed.next({ project: 'web', environment: 'staging' });
    removed.next({ project: 'mobile', environment: 'production' });
    expect(completed()).toBe(false);

    removed.next({ project: 'web', environment: 'production' });
    expect(completed()).toBe(true);
  });

  it('ends when its project is deleted, and only then', () => {
    const { completed } = subscribe();

    projectRemoved.next('mobile');
    expect(completed()).toBe(false);

    projectRemoved.next('web');
    expect(completed()).toBe(true);
  });

  it('ends when until$ emits, and then sends nothing more', async () => {
    const until = new Subject<void>();
    const { received, completed } = subscribe(until);
    snapshot.resolve(emptySnapshot);
    await vi.waitFor(() => expect(received).toHaveLength(1));

    until.next();
    events.publish('web', flag('dark-mode', true));
    vi.advanceTimersByTime(HEARTBEAT_MS * 2);

    expect(completed()).toBe(true);
    expect(received).toHaveLength(1);
  });

  it('fails the stream when until$ fails', () => {
    const until = new Subject<void>();
    const { failed } = subscribe(until);

    until.error(new Error('Could not check the key.'));

    expect(failed()).toEqual(new Error('Could not check the key.'));
  });

  it('fails the stream when the snapshot cannot load', async () => {
    const { failed } = subscribe();

    snapshot.reject(new Error('The database is down.'));

    await vi.waitFor(() => expect(failed()).toEqual(new Error('The database is down.')));
  });
});
