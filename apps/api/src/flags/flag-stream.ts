import { Injectable, type MessageEvent } from '@nestjs/common';
import {
  type FlagRemovedDto,
  FlagStreamEvent,
  SDK_STREAM_HEARTBEAT_MS,
  toFlagConfig,
} from '@jdevel/switchyard-common';
import { EMPTY, Observable, filter, merge } from 'rxjs';
import { EnvironmentsService } from '../environments/environments.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { type FlagEvent, FlagEvents } from './flag-events.js';
import { FlagsService } from './flags.service.js';

/** Under the ~60s idle cutoff of common proxies, Railway's included. */
export const HEARTBEAT_MS = SDK_STREAM_HEARTBEAT_MS;

/**
 * What the stream of `project`'s `environment` sends for `event`, or null when it is
 * about another.
 */
function messageFor(event: FlagEvent, project: string, environment: string): MessageEvent | null {
  if (event.kind === 'removed') {
    if (event.removal.project !== project || event.removal.environment !== environment) {
      return null;
    }
    const data: FlagRemovedDto = { key: event.removal.key };
    return { type: FlagStreamEvent.FlagRemoved, data };
  }
  if (event.project !== project) {
    return null;
  }
  const config = toFlagConfig(event.flag, environment);
  return config ? { type: FlagStreamEvent.Flag, data: config } : null;
}

/**
 * Server-sent events of the flags in one environment of one project, for an `@Sse()` handler to return. A
 * `snapshot` of every flag comes first, then a `flag` event with a flag's new config each
 * time one changes, a `flag-removed` event each time one is taken out of the environment,
 * and a comment every 25s to keep proxies from closing an idle connection. A client that
 * reconnects gets a fresh snapshot.
 */
@Injectable()
export class FlagStream {
  constructor(
    private readonly flagsService: FlagsService,
    private readonly environmentsService: EnvironmentsService,
    private readonly projectsService: ProjectsService,
    private readonly events: FlagEvents,
  ) {}

  /**
   * The environment's events. They end when the environment or its project is deleted, or when
   * `until$` first emits, for whatever else ends a client's access. An error from `until$`
   * fails the stream.
   */
  forEnvironment(
    project: string,
    environment: string,
    until$: Observable<unknown> = EMPTY,
  ): Observable<MessageEvent> {
    const end$ = merge(
      this.environmentsService.removed$.pipe(
        filter((removed) => removed.project === project && removed.environment === environment),
      ),
      this.projectsService.removed$.pipe(filter((key) => key === project)),
      until$,
    );

    return new Observable<MessageEvent>((subscriber) => {
      // Listen before reading the snapshot, so a change committed in between is held
      // and sent after it rather than lost.
      let held: MessageEvent[] | null = [];
      const changes = this.events.events$.subscribe((event) => {
        const message = messageFor(event, project, environment);
        if (!message) {
          return;
        }
        if (held) {
          held.push(message);
        } else {
          subscriber.next(message);
        }
      });

      const sendSnapshot = async () => {
        try {
          const snapshot = await this.flagsService.snapshot(project, environment);
          subscriber.next({ type: FlagStreamEvent.Snapshot, data: snapshot });
          for (const message of held ?? []) {
            subscriber.next(message);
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
