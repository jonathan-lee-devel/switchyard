import type { UserDto } from '@jdevel/switchyard-common';

// Types `@CurrentUser()`, and what the session store hands `SessionAuth` with each
// session: its user, read in the same query.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UserDto;
    sessionExtra: { user: UserDto };
  }
}
