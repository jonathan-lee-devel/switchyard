import { Injectable, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { DrizzleSessionStore } from './drizzle-session.store.js';
import { SessionAuth } from './session-auth.js';
import { UsersService } from './users.service.js';

/** Creates the first admin from the environment once the database is up. */
@Injectable()
class FirstAdmin implements OnApplicationBootstrap {
  constructor(private readonly users: UsersService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.users.createFirstAdmin();
  }
}

/**
 * Sign-in for the admin portal: users, their sessions in Postgres and the cookie
 * provider. `AuthenticationModule` in the root module adds the global guard, so
 * every route needs a session unless it is marked `@Public()`.
 */
@Module({
  controllers: [AuthController],
  providers: [DrizzleSessionStore, SessionAuth, UsersService, FirstAdmin],
  exports: [UsersService],
})
export class AuthModule {}
