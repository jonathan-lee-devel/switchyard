import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EnvironmentsModule } from './environments/environments.module.js';
import { FlagsModule } from './flags/flags.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [
    // Its global guard makes every route require a signed-in user; `@Public()` opens one.
    AuthenticationModule.forRoot({ session: { absoluteTtl: '7d', idleTtl: '1d' } }),
    DatabaseModule,
    AuthModule,
    HealthModule,
    EnvironmentsModule,
    FlagsModule,
  ],
})
export class AppModule {}
