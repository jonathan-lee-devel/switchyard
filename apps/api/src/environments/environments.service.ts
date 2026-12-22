import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { CreateEnvironmentDto, EnvironmentDto } from '@jdevel/switchyard-common';
import { and, asc, eq, max, notExists } from 'drizzle-orm';
import { type Observable, Subject } from 'rxjs';
import type { Database } from '../database/database.js';
import { isForeignKeyViolation, isUniqueViolation } from '../database/errors.js';
import { environments, flagStates, flags } from '../database/schema.js';
import { environmentExists, noProject, requireProject } from '../projects/project-lookup.js';

type EnvironmentRow = typeof environments.$inferSelect;

/** An environment, named by its project and its key within it. */
export interface EnvironmentRef {
  project: string;
  environment: string;
}

function toDto({ key, name, production }: EnvironmentRow): EnvironmentDto {
  return { key, name, production };
}

@Injectable()
export class EnvironmentsService {
  private readonly removed = new Subject<EnvironmentRef>();

  /**
   * Each environment once its deletion is committed, so its flag streams can close.
   * In-process, like `FlagEvents`. Environments deleted with their project are not named
   * here: `ProjectsService.removed$` covers them.
   */
  readonly removed$: Observable<EnvironmentRef> = this.removed.asObservable();

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** The project's environments, in display order. */
  async list(project: string): Promise<EnvironmentDto[]> {
    await requireProject(this.db, project);
    const rows = await this.db
      .select()
      .from(environments)
      .where(eq(environments.projectKey, project))
      .orderBy(asc(environments.position));
    return rows.map(toDto);
  }

  exists(project: string, key: string): Promise<boolean> {
    return environmentExists(this.db, project, key);
  }

  /**
   * Adds an environment after the project's others. It starts with a copy of every flag
   * in `copyFrom`, another of the project's environments, or with no flags.
   */
  async create(project: string, body: CreateEnvironmentDto): Promise<EnvironmentDto> {
    try {
      return await this.db.transaction(async (tx) => {
        await requireProject(tx, project);
        if (await environmentExists(tx, project, body.key)) {
          throw conflict(body.key);
        }

        let states: (typeof flagStates.$inferInsert)[] = [];
        if (body.copyFrom !== null) {
          const source = body.copyFrom;
          if (!(await environmentExists(tx, project, source))) {
            throw new BadRequestException(`There is no environment "${source}" to copy.`);
          }
          const rows = await tx
            .select()
            .from(flagStates)
            .where(and(eq(flagStates.projectKey, project), eq(flagStates.environmentKey, source)));
          states = rows.map((state) => ({
            projectKey: project,
            flagKey: state.flagKey,
            environmentKey: body.key,
            enabled: state.enabled,
            killedAt: state.killedAt,
            strategy: state.strategy,
          }));
        }

        const [{ last }] = await tx
          .select({ last: max(environments.position) })
          .from(environments)
          .where(eq(environments.projectKey, project));
        const [row] = await tx
          .insert(environments)
          .values({
            projectKey: project,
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
      // And the project can be deleted after the check: its foreign key stops the insert.
      if (isUniqueViolation(error)) {
        throw conflict(body.key);
      }
      throw isForeignKeyViolation(error) ? noProject(project) : error;
    }
  }

  /**
   * Removes an environment and every flag's state in it, deletes the project's flags
   * that were in no other environment, and closes its flag streams.
   */
  async remove(project: string, key: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(environments)
        .where(and(eq(environments.projectKey, project), eq(environments.key, key)))
        .returning({ key: environments.key });
      if (deleted.length === 0) {
        await requireProject(tx, project);
        throw new NotFoundException(`The project "${project}" has no environment "${key}".`);
      }
      await tx.delete(flags).where(
        and(
          eq(flags.projectKey, project),
          notExists(
            tx
              .select({ flagKey: flagStates.flagKey })
              .from(flagStates)
              .where(
                and(eq(flagStates.projectKey, flags.projectKey), eq(flagStates.flagKey, flags.key)),
              ),
          ),
        ),
      );
    });
    this.removed.next({ project, environment: key });
  }
}

function conflict(key: string): ConflictException {
  return new ConflictException(`The project already has an environment with the key "${key}".`);
}
