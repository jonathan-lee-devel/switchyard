import { randomBytes } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { type CreateSdkKeyDto, SDK_KEY_PREFIX, type SdkKeyDto } from '@jdevel/switchyard-common';
import { and, asc, eq, isNull, lt, or } from 'drizzle-orm';
import { type Observable, Subject, defer, filter, map, merge, take } from 'rxjs';
import type { Database } from '../database/database.js';
import { isForeignKeyViolation } from '../database/errors.js';
import { sdkKeys } from '../database/schema.js';
import { requireEnvironment } from '../projects/project-lookup.js';

type SdkKeyRow = typeof sdkKeys.$inferSelect;

/** How stale `lastUsedAt` may get, so a busy key is not written on every request. */
export const LAST_USED_PRECISION_MS = 60_000;

/** What signing an app in needs of a key. */
export interface StoredSdkKey {
  id: string;
  key: string;
  project: string;
  environment: string;
}

function toDto(row: SdkKeyRow): SdkKeyDto {
  return {
    id: row.id,
    project: row.projectKey,
    environment: row.environmentKey,
    name: row.name,
    key: row.key,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

/**
 * A new key, `sysdk_<id>_<secret>`: 64 random bits of public id and 256 of secret, the
 * format `@nestjs/authentication`'s `ApiKeyProvider` reads.
 */
export function generateSdkKey(): { id: string; key: string } {
  const id = randomBytes(8).toString('hex');
  return { id, key: `${SDK_KEY_PREFIX}_${id}_${randomBytes(32).toString('base64url')}` };
}

@Injectable()
export class SdkKeysService {
  private readonly revoked = new Subject<string>();

  /**
   * The id of each key once its revocation is committed, so streams opened with it can
   * close. In-process, like `FlagEvents`. Keys that go with their environment are not
   * named here: `EnvironmentsService.removed$` and `ProjectsService.removed$` cover them.
   */
  readonly revoked$: Observable<string> = this.revoked.asObservable();

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** The keys of one of the project's environments, oldest first. */
  async list(project: string, environment: string): Promise<SdkKeyDto[]> {
    await requireEnvironment(this.db, project, environment);
    const rows = await this.db
      .select()
      .from(sdkKeys)
      .where(and(eq(sdkKeys.projectKey, project), eq(sdkKeys.environmentKey, environment)))
      .orderBy(asc(sdkKeys.createdAt), asc(sdkKeys.id));
    return rows.map(toDto);
  }

  /** Issues a new key that reads the project's `environment`. */
  async create(project: string, environment: string, body: CreateSdkKeyDto): Promise<SdkKeyDto> {
    const { id, key } = generateSdkKey();
    try {
      const [row] = await this.db
        .insert(sdkKeys)
        .values({ id, key, projectKey: project, environmentKey: environment, name: body.name })
        .returning();
      return toDto(row);
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        // Name what is missing: the project or its environment.
        await requireEnvironment(this.db, project, environment);
      }
      throw error;
    }
  }

  /**
   * Emits once, when the key stops working: on its revocation, or at once if it already
   * has, for a request that signed in just before. It listens before it checks, so a
   * revocation in between is not missed. Deleting the key's environment or project deletes
   * the key, which this covers too, though their `removed$` usually says so first.
   */
  revocationOf(id: string): Observable<void> {
    return merge(
      this.revoked$.pipe(filter((revoked) => revoked === id)),
      defer(() => this.findForAuth(id)).pipe(filter((stored) => stored === undefined)),
    ).pipe(
      take(1),
      map(() => undefined),
    );
  }

  /** The key with this id, for signing an app in, or undefined when there is none. */
  async findForAuth(id: string): Promise<StoredSdkKey | undefined> {
    const [row] = await this.db
      .select({
        id: sdkKeys.id,
        key: sdkKeys.key,
        project: sdkKeys.projectKey,
        environment: sdkKeys.environmentKey,
      })
      .from(sdkKeys)
      .where(eq(sdkKeys.id, id));
    return row;
  }

  /**
   * Records that an app used the key. Writes only when `lastUsedAt` is unset or more than
   * `LAST_USED_PRECISION_MS` old, in the same statement, so concurrent requests need no lock.
   */
  async touch(id: string, now = new Date()): Promise<void> {
    const staleBefore = new Date(now.getTime() - LAST_USED_PRECISION_MS);
    await this.db
      .update(sdkKeys)
      .set({ lastUsedAt: now })
      .where(
        and(
          eq(sdkKeys.id, id),
          or(isNull(sdkKeys.lastUsedAt), lt(sdkKeys.lastUsedAt, staleBefore)),
        ),
      );
  }

  /** Deletes a key, which stops it working, and closes the streams opened with it. */
  async revoke(project: string, environment: string, id: string): Promise<void> {
    const deleted = await this.db
      .delete(sdkKeys)
      .where(
        and(
          eq(sdkKeys.id, id),
          eq(sdkKeys.projectKey, project),
          eq(sdkKeys.environmentKey, environment),
        ),
      )
      .returning({ id: sdkKeys.id });
    if (deleted.length === 0) {
      await requireEnvironment(this.db, project, environment);
      throw new NotFoundException(`The environment "${environment}" has no SDK key "${id}".`);
    }
    this.revoked.next(id);
  }
}
