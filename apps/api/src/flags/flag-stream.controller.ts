import {
  Controller,
  Header,
  type MessageEvent,
  NotFoundException,
  Param,
  Sse,
} from '@nestjs/common';
import {
  type FlagConfigDto,
  type FlagDto,
  type FlagSnapshotDto,
  FlagStreamEvent,
  toFlagConfig,
} from '@switchyard/common';
import { Observable } from 'rxjs';
import { environmentKeySchema } from '../environments/environment.schemas.js';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagEvents } from './flag-events.js';
import { FlagsService } from './flags.service.js';

/** Under the ~60s idle cutoff of common proxies, Railway's included. */
export const HEARTBEAT_MS = 25_000;

function flagEvent(config: FlagConfigDto): MessageEvent {
  return { type: FlagStreamEvent.Flag, data: config };
}

/**
 * `GET /api/environments/:environment/stream`: server-sent events for apps. It opens with
 * a `snapshot` of every flag in the environment, then sends a `flag` event with a flag's
 * new config each time one changes, and a comment every 25s to keep proxies from closing
 * an idle connection. A client that reconnects gets a fresh snapshot. Deleting the
 * environment ends the stream, and a reconnect then answers 404.
 */
@Controller('environments')
export class FlagStreamController {
  constructor(
    private readonly flagsService: FlagsService,
    private readonly environmentsService: EnvironmentsService,
    private readonly events: FlagEvents,
  ) {}

  @Sse(':environment/stream')
  // Tells nginx (the web and docs images) not to buffer the stream.
  @Header('X-Accel-Buffering', 'no')
  async stream(
    @Param('environment', { schema: environmentKeySchema }) environment: string,
  ): Promise<Observable<MessageEvent>> {
    if (!(await this.environmentsService.exists(environment))) {
      throw new NotFoundException(`There is no environment "${environment}".`);
    }
    return this.events$(environment);
  }

  private events$(environment: string): Observable<MessageEvent> {
    const configIn = (flag: FlagDto) => toFlagConfig(flag, environment);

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
          const flags = await this.flagsService.list();
          const snapshot: FlagSnapshotDto = {
            environment,
            flags: flags.flatMap((flag) => configIn(flag) ?? []),
          };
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

      const removal = this.environmentsService.removed$.subscribe((key) => {
        if (key === environment) {
          subscriber.complete();
        }
      });

      const heartbeat = setInterval(() => subscriber.next({ comment: 'keep-alive' }), HEARTBEAT_MS);

      // Runs when the client disconnects.
      return () => {
        changes.unsubscribe();
        removal.unsubscribe();
        clearInterval(heartbeat);
      };
    });
  }
}
