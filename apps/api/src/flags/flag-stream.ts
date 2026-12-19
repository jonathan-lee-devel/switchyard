import { Injectable, type MessageEvent } from '@nestjs/common';
import {
  type FlagConfigDto,
  type FlagDto,
  FlagStreamEvent,
  toFlagConfig,
} from '@switchyard/common';
import { EMPTY, Observable, filter, merge } from 'rxjs';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagEvents } from './flag-events.js';
import { FlagsService } from './flags.service.js';

/** Under the ~60s idle cutoff of common proxies, Railway's included. */
export const HEARTBEAT_MS = 25_000;

function flagEvent(config: FlagConfigDto): MessageEvent {
  return { type: FlagStreamEvent.Flag, data: config };
}

/**
 * Server-sent events of one environment's flags, for an `@Sse()` handler to return. A
 * `snapshot` of every flag comes first, then a `flag` event with a flag's new config each
 * time one changes, and a comment every 25s to keep proxies from closing an idle
 * connection. A client that reconnects gets a fresh snapshot.
 */
@Injectable()
export class FlagStream {
  constructor(
    private readonly flagsService: FlagsService,
    private readonly environmentsService: EnvironmentsService,
    private readonly events: FlagEvents,
  ) {}

  /**
   * The environment's events. They end when the environment is deleted, or when
   * `until$` first emits, for whatever else ends a client's access. An error from `until$`
   * fails the stream.
   */
  forEnvironment(
    environment: string,
    until$: Observable<unknown> = EMPTY,
  ): Observable<MessageEvent> {
    const configIn = (flag: FlagDto) => toFlagConfig(flag, environment);
    const end$ = merge(
      this.environmentsService.removed$.pipe(filter((key) => key === environment)),
      until$,
    );

    return new Observable<MessageEvent>((subscriber) => {
      // Listen before reading the snapshot, so a change committed in between is held
      // and sent after it rather than lost.
      let held: FlagConfigDto[] | null = [];
      const changes = this.events.changes$.subscribe((flag) => {
        const config = configIn(flag);
        if (!config) {
          return;
        }
        if (held) {
          held.push(config);
        } else {
          subscriber.next(flagEvent(config));
        }
      });

      const sendSnapshot = async () => {
        try {
          const snapshot = await this.flagsService.snapshot(environment);
          subscriber.next({ type: FlagStreamEvent.Snapshot, data: snapshot });
          for (const config of held ?? []) {
            subscriber.next(flagEvent(config));
          }
          held = null;
        } catch (error) {
          subscriber.error(error);
        }
      };
      void sendSnapshot();

      const end = end$.subscribe({
        next: () => subscriber.complete(),
        // A check of whether the client may stay that failed: fail the stream, and the
        // client's reconnect asks again.
        error: (error: unknown) => subscriber.error(error),
      });

      const heartbeat = setInterval(() => subscriber.next({ comment: 'keep-alive' }), HEARTBEAT_MS);

      // Runs when the client disconnects, and when the stream ends.
      return () => {
        changes.unsubscribe();
        end.unsubscribe();
        clearInterval(heartbeat);
      };
    });
  }
}
