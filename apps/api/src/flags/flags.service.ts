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
  onValue,
} from '@switchyard/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database, Executor } from '../database/database.js';
import { isUniqueViolation } from '../database/errors.js';
import { environments, flagStates, flags } from '../database/schema.js';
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

  /** Every flag, oldest first, with its state in each environment. */
  async list(): Promise<FlagDto[]> {
    const rows = await this.db.select().from(flags).orderBy(asc(flags.createdAt), asc(flags.key));
    return this.withStates(this.db, rows);
  }

  async get(key: string): Promise<FlagDto> {
    const [flag] = await this.withStates(this.db, [await this.findRow(this.db, key)]);
    return flag;
  }

  /**
   * Every flag's config in one environment, oldest first: what an app needs to evaluate
   * them, and nothing of the admin's. Reads only that environment's states. Empty for an
   * environment that does not exist.
   */
  async snapshot(environment: string): Promise<FlagSnapshotDto> {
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
        and(eq(flagStates.flagKey, flags.key), eq(flagStates.environmentKey, environment)),
      )
      .orderBy(asc(flags.createdAt), asc(flags.key));

    return {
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

  /** Creates a flag that is on in `enabledIn` and off in every other environment. */
  async create(body: CreateFlagDto): Promise<FlagDto> {
    return this.published(await this.insert(body));
  }

  /** Changes a flag in one environment: on or off, its kill switch, its strategy or its values. */
  async update(key: string, body: UpdateFlagDto): Promise<FlagDto> {
    return this.published(await this.change(key, body));
  }

  /** Tells the stream about a change once it is committed, and hands the flag back. */
  private published(flag: FlagDto): FlagDto {
    this.events.publish(flag);
    return flag;
  }

  private async insert(body: CreateFlagDto): Promise<FlagDto> {
    try {
      return await this.db.transaction(async (tx) => {
        const envs = await tx.select({ key: environments.key }).from(environments);
        const unknown = body.enabledIn.find((key) => !envs.some((env) => env.key === key));
        if (unknown !== undefined) {
          throw new BadRequestException(`There is no environment "${unknown}".`);
        }
        const [taken] = await tx
          .select({ key: flags.key })
          .from(flags)
          .where(eq(flags.key, body.key));
        if (taken) {
          throw conflict(body.key);
        }

        const values = body.type === FlagType.Boolean ? BOOLEAN_VALUES : (body.values ?? []);
        const now = new Date();
        const [row] = await tx
          .insert(flags)
          .values({
            key: body.key,
            name: body.name,
            description: body.description,
            type: body.type,
            values,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        if (envs.length > 0) {
          await tx.insert(flagStates).values(
            envs.map((env) => ({
              flagKey: body.key,
              environmentKey: env.key,
              enabled: body.enabledIn.includes(env.key),
              strategy: { kind: 'everyone' as const, serve: onValue({ values }) },
            })),
          );
        }
        const [flag] = await this.withStates(tx, [row]);
        return flag;
      });
    } catch (error) {
      // Two creates for one key can both pass the check above; the primary key stops one.
      throw isUniqueViolation(error) ? conflict(body.key) : error;
    }
  }

  private change(key: string, body: UpdateFlagDto): Promise<FlagDto> {
    return this.db.transaction(async (tx) => {
      const row = await this.findRow(tx, key, { lock: true });
      const states = await tx.select().from(flagStates).where(eq(flagStates.flagKey, key));
      const state = states.find((candidate) => candidate.environmentKey === body.environment);
      if (!state) {
        throw new BadRequestException(`There is no environment "${body.environment}".`);
      }
      if (body.values && row.type !== FlagType.Variants) {
        throw new BadRequestException('Only variant flags have editable values.');
      }

      const values = body.values ?? row.values;
      const strategy = body.strategy ?? state.strategy;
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

      const now = new Date();
      const killedAt =
        body.killed === undefined ? state.killedAt : body.killed ? (state.killedAt ?? now) : null;
      await tx.update(flags).set({ values, updatedAt: now }).where(eq(flags.key, key));
      await tx
        .update(flagStates)
        .set({ enabled: body.enabled ?? state.enabled, killedAt, strategy })
        .where(and(eq(flagStates.flagKey, key), eq(flagStates.environmentKey, body.environment)));

      const [flag] = await this.withStates(tx, [{ ...row, values, updatedAt: now }]);
      return flag;
    });
  }

  private async findRow(
    db: Executor,
    key: string,
    { lock = false }: { lock?: boolean } = {},
  ): Promise<FlagRow> {
    const query = db.select().from(flags).where(eq(flags.key, key));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) {
      throw new NotFoundException(`There is no flag with the key "${key}".`);
    }
    return row;
  }

  /** Adds each flag's state in every environment, in environment order. */
  private async withStates(db: Executor, rows: readonly FlagRow[]): Promise<FlagDto[]> {
    if (rows.length === 0) {
      return [];
    }
    const states = await db
      .select({ state: flagStates })
      .from(flagStates)
      .innerJoin(environments, eq(flagStates.environmentKey, environments.key))
      .where(
        inArray(
          flagStates.flagKey,
          rows.map((row) => row.key),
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

function conflict(key: string): ConflictException {
  return new ConflictException(`A flag with the key "${key}" already exists.`);
}
