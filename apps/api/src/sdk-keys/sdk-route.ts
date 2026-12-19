import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Authenticate } from '@nestjs/authentication';
import { SDK_ROUTE, type SdkClient, SdkKeyAuth } from './sdk-key-auth.js';

/**
 * Makes a controller or handler an SDK route: an SDK key signs in on it, and nothing
 * else does. Everywhere else an SDK key counts as no credentials.
 */
export function SdkRoute(): ClassDecorator & MethodDecorator {
  return applyDecorators(SetMetadata(SDK_ROUTE, true), Authenticate({ providers: [SdkKeyAuth] }));
}

function isSdkClient(user: unknown): user is SdkClient {
  return (
    typeof user === 'object' &&
    user !== null &&
    'keyId' in user &&
    typeof user.keyId === 'string' &&
    'project' in user &&
    typeof user.project === 'string' &&
    'environment' in user &&
    typeof user.environment === 'string'
  );
}

/**
 * The SDK key a request signed in with, and its project and environment. `@CurrentUser()` is typed
 * for admins, so SDK routes read their caller with this instead.
 */
export const CurrentSdkClient = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SdkClient => {
    const { user } = context.switchToHttp().getRequest<{ user?: unknown }>();
    if (!isSdkClient(user)) {
      throw new Error('@CurrentSdkClient() reads SDK keys, which sign in on @SdkRoute() only.');
    }
    return user;
  },
);
