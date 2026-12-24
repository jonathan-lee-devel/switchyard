import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  type CreateFlagDto,
  type FlagDto,
  type FlagEnvironmentStateDto,
  type FlagSnapshotDto,
  FlagType,
  type FlagValue,
  type UpdateFlagDto,
  changeStrategy,
  onValue,
  pauseProblem,
  strategyAttributes,
} from '@jdevel/switchyard-common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database, Executor } from '../database/database.js';
import { isForeignKeyViolation, isUniqueViolation } from '../database/errors.js';
import { environments, flagStates, flags, userAttributes } from '../database/schema.js';
import { environmentExists, noProject, requireProject } from '../projects/project-lookup.js';
import { FlagEvents } from './flag-events.js';
import { strategyProblem } from './flag-rules.js';

type FlagRow = typeof flags.$inferSelect;

const BOOLEAN_VALUES: FlagValue[] = [false, true];

@Injectable()
export class FlagsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly events: FlagEvents,
  ) {}

  /** The project's flags, oldest first, each with its state in every environment. */
  async list(project: string): Promise<FlagDto[]> {
    await requireProject(this.db, project);
    const rows = await this.db
      .select()
      .from(flags)
      .where(eq(flags.projectKey, project))
      .orderBy(asc(flags.createdAt), asc(flags.key));
    return this.withStates(this.db, project, rows);
  }

  async get(project: string, key: string): Promise<FlagDto> {
    const [flag] = await this.withStates(this.db, project, [
      await this.findRow(this.db, project, key),
    ]);
    return flag;
  }

  /**
   * Every flag's config in one environment, oldest first: what an app needs to evaluate
   * them, and nothing of the admin's. Reads only that environment's states. Empty for an
   * environment that does not exist.
   */
  async snapshot(project: string, environment: string): Promise<FlagSnapshotDto> {
    const rows = await this.db
      .select({
        key: flags.key,
        type: flags.type,
        values: flags.values,
        updatedAt: flags.updatedAt,
        enabled: flagStates.enabled,
        killedAt: flagStates.killedAt,
        strategy: flagStates.strategy,
      })
      .from(flags)
      .innerJoin(
        flagStates,
        and(
          eq(flagStates.projectKey, flags.projectKey),
          eq(flagStates.flagKey, flags.key),
          eq(flagStates.environmentKey, environment),
        ),
      )
      .where(eq(flags.projectKey, project))
      .orderBy(asc(flags.createdAt), asc(flags.key));
    return {
      project,
      environment,
      // The same shape as `toFlagConfig`, which the stream's changes go through.
      flags: rows.map((row) => ({
        key: row.key,
        type: row.type,
        values: row.values,
        enabled: row.enabled,
        killed: row.killedAt !== null,
        strategy: row.strategy,
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  /**
   * Creates a flag in every environment of the project: on in `enabledIn` and off in the
   * others.
   */
  async create(project: string, body: CreateFlagDto): Promise<FlagDto> {
    return this.published(project, await this.insert(project, body));
  }

  /** Changes a flag in one environment: on or off, its kill switch, its strategy or its values. */
  async update(project: string, key: string, body: UpdateFlagDto): Promise<FlagDto> {
    return this.published(project, await this.change(project, key, body));
  }

  /**
   * Takes a flag out of one environment, deleting its state there, and deletes the flag
   * itself once no environment has it. Tells that environment's stream once committed.
   */
  async removeFromEnvironment(project: string, key: string, environment: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.findRow(tx, project, key, { lock: true });
      const deleted = await tx
        .delete(flagStates)
        .where(
          and(
            eq(flagStates.projectKey, project),
            eq(flagStates.flagKey, key),
            eq(flagStates.environmentKey, environment),
          ),
        )
        .returning({ key: flagStates.flagKey });
      if (deleted.length === 0) {
        throw await notInEnvironment(tx, project, key, environment);
      }
      const [left] = await tx
        .select({ key: flagStates.flagKey })
        .from(flagStates)
        .where(and(eq(flagStates.projectKey, project), eq(flagStates.flagKey, key)))
        .limit(1);
      if (!left) {
        await tx.delete(flags).where(and(eq(flags.projectKey, project), eq(flags.key, key)));
      }
    });
    this.events.publishRemoval({ project, key, environment });
  }

  /** Tells the stream about a change once it is committed, and hands the flag back. */
  private published(project: string, flag: FlagDto): FlagDto {
    this.events.publish(project, flag);
    return flag;
  }

  private async insert(project: string, body: CreateFlagDto): Promise<FlagDto> {
    try {
      return await this.db.transaction(async (tx) => {
        const envs = await tx
          .select({ key: environments.key })
          .from(environments)
          .where(eq(environments.projectKey, project));
        if (envs.length === 0) {
          await requireProject(tx, project);
          throw new BadRequestException('Create an environment before adding flags.');
        }
        const unknown = body.enabledIn.find((key) => !envs.some((env) => env.key === key));
        if (unknown !== undefined) {
          throw new BadRequestException(`There is no environment "${unknown}".`);
        }
        const [taken] = await tx
          .select({ key: flags.key })
          .from(flags)
          .where(and(eq(flags.projectKey, project), eq(flags.key, body.key)));
        if (taken) {
          throw conflict(body.key);
        }

        const values = body.type === FlagType.Boolean ? BOOLEAN_VALUES : (body.values ?? []);
        const now = new Date();
        const [row] = await tx
          .insert(flags)
          .values({
            projectKey: project,
            key: body.key,
            name: body.name,
            description: body.description,
            type: body.type,
            values,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        await tx.insert(flagStates).values(
          envs.map((env) => ({
            projectKey: project,
            flagKey: body.key,
            environmentKey: env.key,
            enabled: body.enabledIn.includes(env.key),
            strategy: { kind: 'everyone' as const, serve: onValue({ values }) },
          })),
        );
        const [flag] = await this.withStates(tx, project, [row]);
        return flag;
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

  private change(project: string, key: string, body: UpdateFlagDto): Promise<FlagDto> {
    return this.db.transaction(async (tx) => {
      const row = await this.findRow(tx, project, key, { lock: true });
      const states = await tx
        .select()
        .from(flagStates)
        .where(and(eq(flagStates.projectKey, project), eq(flagStates.flagKey, key)));
      const state = states.find((candidate) => candidate.environmentKey === body.environment);
      if (!state) {
        throw await notInEnvironment(tx, project, key, body.environment);
      }
      if (body.values && row.type !== FlagType.Variants) {
        throw new BadRequestException('Only variant flags have editable values.');
      }

      const pausing = pauseProblem(state.strategy, body);
      if (pausing) {
        throw new BadRequestException(pausing);
      }
      if (body.strategy) {
        await requireAttributes(tx, project, strategyAttributes(body.strategy));
      }

      const now = new Date();
      const values = body.values ?? row.values;
      const strategy = changeStrategy(state.strategy, body, now.toISOString());
      // New values must still cover what every environment serves, not only this one.
      for (const other of states) {
        const changing = other.environmentKey === body.environment;
        const problem = strategyProblem(changing ? strategy : other.strategy, values);
        if (problem) {
          throw new BadRequestException(
            changing ? problem : `${problem} ${other.environmentKey} still serves it.`,
          );
        }
      }

      const killedAt =
        body.killed === undefined ? state.killedAt : body.killed ? (state.killedAt ?? now) : null;
      await tx
        .update(flags)
        .set({ values, updatedAt: now })
        .where(and(eq(flags.projectKey, project), eq(flags.key, key)));
      await tx
        .update(flagStates)
        .set({ enabled: body.enabled ?? state.enabled, killedAt, strategy })
        .where(
          and(
            eq(flagStates.projectKey, project),
            eq(flagStates.flagKey, key),
            eq(flagStates.environmentKey, body.environment),
          ),
        );
      const [flag] = await this.withStates(tx, project, [{ ...row, values, updatedAt: now }]);
      return flag;
    });
  }

  /** The flag's row, or not found naming the project or the flag, whichever is missing. */
  private async findRow(
    db: Executor,
    project: string,
    key: string,
    { lock = false }: { lock?: boolean } = {},
  ): Promise<FlagRow> {
    const query = db
      .select()
      .from(flags)
      .where(and(eq(flags.projectKey, project), eq(flags.key, key)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) {
      await requireProject(db, project);
      throw new NotFoundException(`There is no flag with the key "${key}".`);
    }
    return row;
  }

  /** Adds each flag's state in every environment, in environment order. */
  private async withStates(
    db: Executor,
    project: string,
    rows: readonly FlagRow[],
  ): Promise<FlagDto[]> {
    if (rows.length === 0) {
      return [];
    }
    const states = await db
      .select({ state: flagStates })
      .from(flagStates)
      .innerJoin(
        environments,
        and(
          eq(flagStates.projectKey, environments.projectKey),
          eq(flagStates.environmentKey, environments.key),
        ),
      )
      .where(
        and(
          eq(flagStates.projectKey, project),
          inArray(
            flagStates.flagKey,
            rows.map((row) => row.key),
          ),
        ),
      )
      .orderBy(asc(environments.position));
    return rows.map((row) => ({
      key: row.key,
      name: row.name,
      description: row.description,
      type: row.type,
      values: row.values,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      environments: Object.fromEntries(
        states
          .filter(({ state }) => state.flagKey === row.key)
          .map(({ state }): [string, FlagEnvironmentStateDto] => [
            state.environmentKey,
            {
              enabled: state.enabled,
              killedAt: state.killedAt?.toISOString() ?? null,
              strategy: state.strategy,
            },
          ]),
      ),
    }));
  }
}

/**
 * The error for a flag with no state in `environment`: a bad request when the project
 * has no such environment, and not found when it does but the flag is not in it.
 */
async function notInEnvironment(
  db: Executor,
  project: string,
  key: string,
  environment: string,
): Promise<BadRequestException | NotFoundException> {
  return (await environmentExists(db, project, environment))
    ? new NotFoundException(`The flag "${key}" is not in the environment "${environment}".`)
    : new BadRequestException(`There is no environment "${environment}".`);
}

/**
 * Throws a bad request unless the project lists every attribute in `names`: a misspelt one
 * would match nobody and say nothing. Locks their rows until the transaction ends, so none
 * is deleted before the strategy that uses it is saved.
 */
async function requireAttributes(
  tx: Executor,
  project: string,
  names: readonly string[],
): Promise<void> {
  if (names.length === 0) {
    return;
  }
  const rows = await tx
    .select({ name: userAttributes.name })
    .from(userAttributes)
    .where(and(eq(userAttributes.projectKey, project), inArray(userAttributes.name, [...names])))
    .for('share');
  const unknown = names.find((name) => !rows.some((row) => row.name === name));
  if (unknown !== undefined) {
    throw new BadRequestException(
      `The project has no user attribute "${unknown}". Add it under User attributes first.`,
    );
  }
}

function conflict(key: string): ConflictException {
  return new ConflictException(`The project already has a flag with the key "${key}".`);
}
