import { NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Executor } from '../database/database.js';
import { environments, projects } from '../database/schema.js';

// Checks for the routes under a project, which answer not found for a project or
// environment that does not exist. They take an executor so they can run in a transaction.

export function noProject(project: string): NotFoundException {
  return new NotFoundException(`There is no project "${project}".`);
}

export async function projectExists(db: Executor, project: string): Promise<boolean> {
  const [row] = await db
    .select({ key: projects.key })
    .from(projects)
    .where(eq(projects.key, project));
  return row !== undefined;
}

/** Throws not found unless the project exists. */
export async function requireProject(db: Executor, project: string): Promise<void> {
  if (!(await projectExists(db, project))) {
    throw noProject(project);
  }
}

export async function environmentExists(
  db: Executor,
  project: string,
  environment: string,
): Promise<boolean> {
  const [row] = await db
    .select({ key: environments.key })
    .from(environments)
    .where(and(eq(environments.projectKey, project), eq(environments.key, environment)));
  return row !== undefined;
}

/** Throws not found, naming the project or the environment, unless both exist. */
export async function requireEnvironment(
  db: Executor,
  project: string,
  environment: string,
): Promise<void> {
  if (!(await environmentExists(db, project, environment))) {
    await requireProject(db, project);
    throw new NotFoundException(`The project "${project}" has no environment "${environment}".`);
  }
}
