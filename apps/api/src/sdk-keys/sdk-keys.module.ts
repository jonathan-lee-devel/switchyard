import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module.js';
import { SdkKeyAuth } from './sdk-key-auth.js';
import { SdkKeysController } from './sdk-keys.controller.js';
import { SdkKeysService } from './sdk-keys.service.js';

/**
 * SDK keys: the admin's endpoints to issue and revoke them, and `SdkKeyAuth`, which signs
 * apps in with them on `@SdkRoute()` routes.
 */
@Module({
  imports: [EnvironmentsModule],
  controllers: [SdkKeysController],
  providers: [SdkKeysService, SdkKeyAuth],
  exports: [SdkKeysService, SdkKeyAuth],
})
export class SdkKeysModule {}
