import { join } from 'node:path';
import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

/**
 * The database as services see it: any async Postgres driver. Production uses
 * node-postgres; tests use PGlite, an in-process Postgres.
 */
export type Database = PgAsyncDatabase<PgQueryResultHKT>;

/** SQL migrations made by `drizzle-kit generate`, at `apps/api/drizzle` from `src/` or `dist/`. */
export const MIGRATIONS_FOLDER = join(import.meta.dirname, '../../drizzle');

/**
 * Connects to the Postgres at `DATABASE_URL` and brings its schema up to date. A
 * self-hosted instance runs one API process, so migrating on startup saves a
 * separate release step.
 */
export async function connectPostgres(url = process.env['DATABASE_URL']): Promise<Database> {
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Point it at a Postgres database, for example ' +
        'postgres://switchyard:switchyard@localhost:5432/switchyard (see the README).',
    );
  }
  const db = drizzle(url);
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
