import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { CreateEnvironmentDto, EnvironmentDto } from '@switchyard/common';
import { asc, eq, max, notExists } from 'drizzle-orm';
import { type Observable, Subject } from 'rxjs';
import type { Database } from '../database/database.js';
import { isUniqueViolation } from '../database/errors.js';
import { environments, flagStates, flags } from '../database/schema.js';

type EnvironmentRow = typeof environments.$inferSelect;

function toDto({ key, name, production }: EnvironmentRow): EnvironmentDto {
  return { key, name, production };
}

@Injectable()
export class EnvironmentsService {
  private readonly removed = new Subject<string>();

  /**
   * The key of each environment once its deletion is committed, so its flag streams can
   * close. In-process, like `FlagEvents`.
   */
  readonly removed$: Observable<string> = this.removed.asObservable();

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Every environment, in display order. */
  async list(): Promise<EnvironmentDto[]> {
    const rows = await this.db.select().from(environments).orderBy(asc(environments.position));
    return rows.map(toDto);
  }

  async exists(key: string): Promise<boolean> {
    const [row] = await this.db
      .select({ key: environments.key })
      .from(environments)
      .where(eq(environments.key, key));
    return row !== undefined;
  }

  /**
   * Adds an environment after the others. It starts with a copy of every flag in
   * `copyFrom`, or with no flags.
   */
  async create(body: CreateEnvironmentDto): Promise<EnvironmentDto> {
    try {
      return await this.db.transaction(async (tx) => {
        const [taken] = await tx
          .select({ key: environments.key })
          .from(environments)
          .where(eq(environments.key, body.key));
        if (taken) {
          throw conflict(body.key);
        }

        let states: (typeof flagStates.$inferInsert)[] = [];
        if (body.copyFrom !== null) {
          const source = body.copyFrom;
          const [found] = await tx
            .select({ key: environments.key })
            .from(environments)
            .where(eq(environments.key, source));
          if (!found) {
            throw new BadRequestException(`There is no environment "${source}" to copy.`);
          }
          const rows = await tx
            .select()
            .from(flagStates)
            .where(eq(flagStates.environmentKey, source));
          states = rows.map((state) => ({
            flagKey: state.flagKey,
            environmentKey: body.key,
            enabled: state.enabled,
            killedAt: state.killedAt,
            strategy: state.strategy,
          }));
        }

        const [{ last }] = await tx.select({ last: max(environments.position) }).from(environments);
        const [row] = await tx
          .insert(environments)
          .values({
            key: body.key,
            name: body.name,
            production: body.production,
            position: (last ?? -1) + 1,
          })
          .returning();
        if (states.length > 0) {
          await tx.insert(flagStates).values(states);
        }
        return toDto(row);
      });
    } catch (error) {
      // Two creates for one key can both pass the check above; the primary key stops one.
      throw isUniqueViolation(error) ? conflict(body.key) : error;
    }
  }

  /**
   * Removes an environment and every flag's state in it, deletes the flags that were in
   * no other environment, and closes its flag streams.
   */
  async remove(key: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(environments)
        .where(eq(environments.key, key))
        .returning({ key: environments.key });
      if (deleted.length === 0) {
        throw new NotFoundException(`There is no environment "${key}".`);
      }
      await tx
        .delete(flags)
        .where(
          notExists(
            tx
              .select({ flagKey: flagStates.flagKey })
              .from(flagStates)
              .where(eq(flagStates.flagKey, flags.key)),
          ),
        );
    });
    this.removed.next(key);
  }
}

function conflict(key: string): ConflictException {
  return new ConflictException(`An environment with the key "${key}" already exists.`);
}
