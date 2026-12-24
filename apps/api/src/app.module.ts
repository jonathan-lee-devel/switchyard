import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EnvironmentsModule } from './environments/environments.module.js';
import { FlagsModule } from './flags/flags.module.js';
import { HealthModule } from './health/health.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { SdkKeysModule } from './sdk-keys/sdk-keys.module.js';
import { SdkModule } from './sdk/sdk.module.js';
import { throttlerOptions } from './rate-limits.js';
import { UserAttributesModule } from './user-attributes/user-attributes.module.js';

@Module({
  imports: [
    // Rate limits per client address; see rate-limits.ts.
    ThrottlerModule.forRoot(throttlerOptions),
    // Its global guard makes every route require a signed-in user; `@Public()` opens one.
    AuthenticationModule.forRoot({ session: { absoluteTtl: '7d', idleTtl: '1d' } }),
    DatabaseModule,
    AuthModule,
    HealthModule,
    ProjectsModule,
    EnvironmentsModule,
    FlagsModule,
    UserAttributesModule,
    SdkKeysModule,
    SdkModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
