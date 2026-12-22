import { createHash } from 'node:crypto';
import { type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ApiKeyProvider,
  type ApiKeyRecord,
  type ApiKeySession,
  AuthenticationRegistry,
  type AuthenticationResult,
} from '@nestjs/authentication';
import { SDK_KEY_PREFIX } from '@jdevel/switchyard-common';
import { SdkKeysService } from './sdk-keys.service.js';

/** Metadata `@SdkRoute()` sets: the only routes an SDK key signs in on. */
export const SDK_ROUTE = 'switchyard:sdk-route';

/** Who an SDK key signs in as: the key, and the one environment of one project it reads. */
export interface SdkClient {
  keyId: string;
  project: string;
  environment: string;
}

/**
 * Signs apps in with an SDK key: `Authorization: Bearer sysdk_<id>_<secret>`.
 *
 * Registered after `SessionAuth`, so the global guard runs it on every route, but it
 * answers only on routes marked `@SdkRoute()` and counts a key anywhere else as no
 * credentials. SDK keys are public, shipped inside apps, so one must never reach the
 * admin API. `@SdkRoute()` in turn lets only this provider run, so an admin's session
 * cookie does not sign in on SDK routes.
 */
@Injectable()
export class SdkKeyAuth extends ApiKeyProvider<SdkClient> {
  private readonly logger = new Logger(SdkKeyAuth.name);

  constructor(
    private readonly sdkKeys: SdkKeysService,
    private readonly reflector: Reflector,
    registry: AuthenticationRegistry,
  ) {
    super({ prefix: SDK_KEY_PREFIX, realm: 'sdk' });
    registry.registerProvider(this, { order: 1 });
  }

  override async authenticate(
    context: ExecutionContext,
  ): Promise<AuthenticationResult<SdkClient, ApiKeySession> | null> {
    if (!this.isSdkRoute(context)) {
      return null;
    }
    const result = await super.authenticate(context);
    if (result) {
      // Not awaited: the request need not wait for the bookkeeping, nor fail with it.
      this.sdkKeys.touch(result.user.keyId).catch((error: unknown) => {
        this.logger.warn(`Could not record the use of SDK key ${result.user.keyId}.`, error);
      });
    }
    return result;
  }

  /** The `WWW-Authenticate` challenge, on SDK routes only; the guard drops an empty one. */
  override challenge(context?: ExecutionContext): string {
    return context && this.isSdkRoute(context) ? super.challenge() : '';
  }

  protected async findKey(id: string): Promise<ApiKeyRecord<SdkClient> | null> {
    const stored = await this.sdkKeys.findForAuth(id);
    if (!stored) {
      return null;
    }
    // Stored whole, as the admin can show it again; the provider compares hashes.
    return {
      hash: createHash('sha256').update(stored.key).digest('base64url'),
      user: { keyId: stored.id, project: stored.project, environment: stored.environment },
    };
  }

  private isSdkRoute(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(SDK_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }
}
