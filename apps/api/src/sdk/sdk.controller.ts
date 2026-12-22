import { Controller, Get, Header, type MessageEvent, Sse } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FlagSnapshotDto } from '@jdevel/switchyard-common';
import type { Observable } from 'rxjs';
import { FlagStream } from '../flags/flag-stream.js';
import { FlagsService } from '../flags/flags.service.js';
import type { SdkClient } from '../sdk-keys/sdk-key-auth.js';
import { SdkKeysService } from '../sdk-keys/sdk-keys.service.js';
import { CurrentSdkClient, SdkRoute } from '../sdk-keys/sdk-route.js';
import { SDK_RATE_LIMIT } from '../rate-limits.js';

/**
 * The routes apps' SDKs call, at `SDK_API_BASE` (`/api/sdk/v1`). An SDK key signs in on
 * them, and nothing else does; the project and environment come from the key, never the URL. Any
 * site may call them (`SDK_CORS`), each address up to `SDK_RATE_LIMIT`.
 */
@SdkRoute()
@Throttle({ default: SDK_RATE_LIMIT })
@Controller('sdk/v1')
export class SdkController {
  constructor(
    private readonly flagsService: FlagsService,
    private readonly flagStream: FlagStream,
    private readonly sdkKeys: SdkKeysService,
  ) {}

  /** `GET /api/sdk/v1/flags`: every flag's config in the key's environment, to start with. */
  @Get('flags')
  @Header('Cache-Control', 'no-store')
  flags(@CurrentSdkClient() client: SdkClient): Promise<FlagSnapshotDto> {
    return this.flagsService.snapshot(client.project, client.environment);
  }

  /**
   * `GET /api/sdk/v1/stream`: the key's environment as server-sent events (see
   * `FlagStream`). It ends when the key is revoked or its environment or project deleted, and a
   * reconnect then answers 401.
   */
  @Sse('stream')
  // Tells nginx (the web and docs images) not to buffer the stream.
  @Header('X-Accel-Buffering', 'no')
  stream(@CurrentSdkClient() client: SdkClient): Observable<MessageEvent> {
    return this.flagStream.forEnvironment(
      client.project,
      client.environment,
      this.sdkKeys.revocationOf(client.keyId),
    );
  }
}
