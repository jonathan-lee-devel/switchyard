import { NotFoundException, type MessageEvent } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { FlagDto } from '@switchyard/common';
import { Subject } from 'rxjs';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagEvents } from './flag-events.js';
import { FlagStreamController, HEARTBEAT_MS } from './flag-stream.controller.js';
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

describe('FlagStreamController', () => {
  let events: FlagEvents;
  let removed: Subject<string>;
  let resolveList: (flags: FlagDto[]) => void;
  let controller: FlagStreamController;

  beforeEach(async () => {
    removed = new Subject<string>();
    const moduleRef = await Test.createTestingModule({
      controllers: [FlagStreamController],
      providers: [
        FlagEvents,
        {
          provide: FlagsService,
          useValue: {
            // The snapshot loads when the test says, so changes can arrive meanwhile.
            list: () =>
              new Promise<FlagDto[]>((resolve) => {
                resolveList = resolve;
              }),
          } satisfies Pick<FlagsService, 'list'>,
        },
        {
          provide: EnvironmentsService,
          useValue: {
            exists: (key: string) => Promise.resolve(key === 'production'),
            removed$: removed.asObservable(),
          } satisfies Pick<EnvironmentsService, 'exists' | 'removed$'>,
        },
      ],
    }).compile();
    controller = moduleRef.get(FlagStreamController);
    events = moduleRef.get(FlagEvents);
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  async function subscribe() {
    const received: MessageEvent[] = [];
    let completed = false;
    const subscription = (await controller.stream('production')).subscribe({
      next: (event) => received.push(event),
      complete: () => {
        completed = true;
      },
    });
    return { received, subscription, completed: () => completed };
  }

  it('holds a change made while the snapshot loads, and sends it after', async () => {
    const { received } = await subscribe();

    events.publish(flag('dark-mode', true));
    expect(received).toEqual([]);

    resolveList([flag('dark-mode', false)]);
    await vi.waitFor(() => expect(received).toHaveLength(2));

    expect(received.map((event) => event.type)).toEqual(['snapshot', 'flag']);
    expect(received[1]?.data).toMatchObject({ key: 'dark-mode', enabled: true });
  });

  it('sends a keep-alive comment every heartbeat, and stops when the client leaves', async () => {
    const { received, subscription } = await subscribe();
    resolveList([]);
    await vi.waitFor(() => expect(received).toHaveLength(1));

    vi.advanceTimersByTime(HEARTBEAT_MS);
    expect(received.at(-1)).toEqual({ comment: 'keep-alive' });

    subscription.unsubscribe();
    events.publish(flag('dark-mode', true));
    vi.advanceTimersByTime(HEARTBEAT_MS * 2);

    expect(received).toHaveLength(2);
  });

  it('ends the stream when its environment is deleted, and only then', async () => {
    const { completed } = await subscribe();
    resolveList([]);

    removed.next('staging');
    expect(completed()).toBe(false);

    removed.next('production');
    expect(completed()).toBe(true);
  });

  it('refuses an unknown environment before streaming', async () => {
    await expect(controller.stream('qa')).rejects.toThrow(NotFoundException);
  });
});
