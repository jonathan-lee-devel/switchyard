import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  type CreateProjectDto,
  DEFAULT_ENVIRONMENTS,
  DEFAULT_USER_ATTRIBUTES,
  type ProjectDto,
  type UpdateProjectDto,
} from '@jdevel/switchyard-common';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { type Observable, Subject } from 'rxjs';
import type { Database, Executor } from '../database/database.js';
import { isUniqueViolation } from '../database/errors.js';
import { environments, flags, projects, sdkKeys, userAttributes } from '../database/schema.js';
import { noProject } from './project-lookup.js';

@Injectable()
export class ProjectsService {
  private readonly removed = new Subject<string>();

  /**
   * The key of each project once its deletion is committed, so the flag streams of its
   * environments can close. In-process, like `FlagEvents`.
   */
  readonly removed$: Observable<string> = this.removed.asObservable();

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Every project, by name, with how many environments and flags it has. */
  list(): Promise<ProjectDto[]> {
    return this.select(this.db);
  }

  async get(key: string): Promise<ProjectDto> {
    const [project] = await this.select(this.db, key);
    if (!project) {
      throw noProject(key);
    }
    return project;
  }

  /**
   * Creates a project with the default environments and user attributes
   * (`DEFAULT_ENVIRONMENTS`, `DEFAULT_USER_ATTRIBUTES`).
   */
  async create(body: CreateProjectDto): Promise<ProjectDto> {
    try {
      return await this.db.transaction(async (tx) => {
        const [taken] = await tx
          .select({ key: projects.key })
          .from(projects)
          .where(eq(projects.key, body.key));
        if (taken) {
          throw conflict(body.key);
        }
        await tx.insert(projects).values({ key: body.key, name: body.name });
        await tx.insert(environments).values(
          DEFAULT_ENVIRONMENTS.map((env, position) => ({
            projectKey: body.key,
            key: env.key,
            name: env.name,
            production: env.production,
            position,
          })),
        );
        await tx.insert(userAttributes).values(
          DEFAULT_USER_ATTRIBUTES.map((attr) => ({
            projectKey: body.key,
            name: attr.name,
            description: attr.description,
            values: attr.values,
          })),
        );
        const [project] = await this.select(tx, body.key);
        return project;
      });
    } catch (error) {
      // Two creates for one key can both pass the check above; the primary key stops one.
      throw isUniqueViolation(error) ? conflict(body.key) : error;
    }
  }

  /** Changes the project's name. Its key never changes. */
  async update(key: string, body: UpdateProjectDto): Promise<ProjectDto> {
    const updated = await this.db
      .update(projects)
      .set({ name: body.name })
      .where(eq(projects.key, key))
      .returning({ key: projects.key });
    if (updated.length === 0) {
      throw noProject(key);
    }
    return this.get(key);
  }

  /**
   * Deletes the project with its environments, flags, user attributes and SDK keys, and
   * closes the flag streams of its environments.
   */
  async remove(key: string): Promise<void> {
    const deleted = await this.db
      .delete(projects)
      .where(eq(projects.key, key))
      .returning({ key: projects.key });
    if (deleted.length === 0) {
      throw noProject(key);
    }
    this.removed.next(key);
  }

  /**
   * Projects with their environments and counts, all of them or the one with `key`. Two
   * queries in all, however many projects there are.
   */
  private async select(db: Executor, key?: string): Promise<ProjectDto[]> {
    const rows = await db
      .select({
        key: projects.key,
        name: projects.name,
        createdAt: projects.createdAt,
        flagCount: count(flags, flags.projectKey),
        sdkKeyCount: count(sdkKeys, sdkKeys.projectKey),
      })
      .from(projects)
      .where(key === undefined ? undefined : eq(projects.key, key))
      .orderBy(asc(sql`lower(${projects.name})`), asc(projects.key));
    if (rows.length === 0) {
      return [];
    }
    const envs = await db
      .select()
      .from(environments)
      .where(
        key === undefined
          ? undefined
          : inArray(
              environments.projectKey,
              rows.map((row) => row.key),
            ),
      )
      .orderBy(asc(environments.position));
    return rows.map((row) => ({
      key: row.key,
      name: row.name,
      createdAt: row.createdAt.toISOString(),
      environments: envs
        .filter((env) => env.projectKey === row.key)
        .map((env) => ({ key: env.key, name: env.name, production: env.production })),
      flagCount: row.flagCount,
      sdkKeyCount: row.sdkKeyCount,
    }));
  }
}

/** How many rows of `table` belong to the project, as a column of a projects query. */
function count(table: PgTable, column: AnyPgColumn) {
  return sql<number>`(select count(*) from ${table} where ${column} = ${projects.key})`.mapWith(
    Number,
  );
}

function conflict(key: string): ConflictException {
  return new ConflictException(`A project with the key "${key}" already exists.`);
}
