import {
  Controller,
  Header,
  type MessageEvent,
  NotFoundException,
  Param,
  Sse,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { environmentKeySchema } from '../environments/environment.schemas.js';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagStream } from './flag-stream.js';

/**
 * `GET /api/environments/:environment/stream`: the environment's flags as server-sent
 * events (see `FlagStream`). Deleting the environment ends the stream, and a reconnect
 * then answers 404.
 */
@Controller('environments')
export class FlagStreamController {
  constructor(
    private readonly environmentsService: EnvironmentsService,
    private readonly flagStream: FlagStream,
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
    return this.flagStream.forEnvironment(environment);
  }
}
