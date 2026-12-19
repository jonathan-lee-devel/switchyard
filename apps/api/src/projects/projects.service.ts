import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  type CreateProjectDto,
  DEFAULT_ENVIRONMENTS,
  type ProjectDto,
  type UpdateProjectDto,
} from '@switchyard/common';
import { asc, eq, sql } from 'drizzle-orm';
import { type Observable, Subject } from 'rxjs';
import type { Database, Executor } from '../database/database.js';
import { isUniqueViolation } from '../database/errors.js';
import { environments, flags, projects } from '../database/schema.js';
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

  /** Creates a project with the default environments (`DEFAULT_ENVIRONMENTS`). */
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
   * Deletes the project with its environments, flags and SDK keys, and closes the flag
   * streams of its environments.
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

  /** Projects with their counts, all of them or the one with `key`. */
  private async select(db: Executor, key?: string): Promise<ProjectDto[]> {
    const rows = await db
      .select({
        key: projects.key,
        name: projects.name,
        createdAt: projects.createdAt,
        environmentCount:
          sql<number>`(select count(*) from ${environments} where ${environments.projectKey} = ${projects.key})`.mapWith(
            Number,
          ),
        flagCount:
          sql<number>`(select count(*) from ${flags} where ${flags.projectKey} = ${projects.key})`.mapWith(
            Number,
          ),
      })
      .from(projects)
      .where(key === undefined ? undefined : eq(projects.key, key))
      .orderBy(asc(sql`lower(${projects.name})`), asc(projects.key));
    return rows.map((row) => ({
      key: row.key,
      name: row.name,
      createdAt: row.createdAt.toISOString(),
      environmentCount: row.environmentCount,
      flagCount: row.flagCount,
    }));
  }
}

function conflict(key: string): ConflictException {
  return new ConflictException(`A project with the key "${key}" already exists.`);
}
