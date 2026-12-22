import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  type SessionRecord,
  SessionCookieProvider,
} from '@nestjs/authentication';
import type { UserDto } from '@jdevel/switchyard-common';

/** Signs requests in from the admin portal's session cookie. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<UserDto> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  /** The store reads the user with the session; none means the user is gone, which ends it. */
  protected validate(session: SessionRecord): UserDto | null {
    return session.extra?.user ?? null;
  }
}
