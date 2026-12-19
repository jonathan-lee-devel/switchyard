import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module.js';
import { SdkKeysController } from './sdk-keys.controller.js';
import { SdkKeysService } from './sdk-keys.service.js';

/** SDK keys: the admin's endpoints to issue and revoke them. */
@Module({
  imports: [EnvironmentsModule],
  controllers: [SdkKeysController],
  providers: [SdkKeysService],
  exports: [SdkKeysService],
})
export class SdkKeysModule {}
