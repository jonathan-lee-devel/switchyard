import { Module } from '@nestjs/common';
import { FlagsModule } from '../flags/flags.module.js';
import { SdkKeysModule } from '../sdk-keys/sdk-keys.module.js';
import { SdkController } from './sdk.controller.js';

/** The API apps' SDKs call with an SDK key: their environment's flags, and its stream. */
@Module({
  imports: [FlagsModule, SdkKeysModule],
  controllers: [SdkController],
})
export class SdkModule {}
