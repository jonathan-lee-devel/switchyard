import { join } from 'node:path';
import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

/**
 * The database as services see it: any async Postgres driver. Production uses
 * node-postgres; tests use PGlite, an in-process Postgres.
 */
export type Database = PgAsyncDatabase<PgQueryResultHKT>;

/** The database, or a transaction on it: both run the same queries. */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

/** SQL migrations made by `drizzle-kit generate`, at `apps/api/drizzle` from `src/` or `dist/`. */
export const MIGRATIONS_FOLDER = join(import.meta.dirname, '../../drizzle');

/** The Postgres that `docker-compose.yml` at the repository root runs for development. */
export const LOCAL_DATABASE_URL = 'postgres://switchyard:switchyard@localhost:5432/switchyard';

/**
 * The database to use: `DATABASE_URL`, or outside production the local development
 * database, so a fresh checkout needs no `.env`. Production must say where its
 * database is, rather than quietly trying localhost.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env['DATABASE_URL'];
  if (url) {
    return url;
  }
  if (env['NODE_ENV'] === 'production') {
    throw new Error(
      'DATABASE_URL is not set. Point it at the Postgres database for this instance (see the README).',
    );
  }
  return LOCAL_DATABASE_URL;
}

/**
 * Connects to Postgres and brings its schema up to date. A self-hosted instance runs
 * one API process, so migrating on startup saves a separate release step.
 */
export async function connectPostgres(url = databaseUrl()): Promise<Database> {
  const db = drizzle(url);
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  } catch (error) {
    await db.$client.end();
    if (!isConnectionError(error)) {
      throw error;
    }
    throw new Error(
      `Could not reach Postgres at ${redactPassword(url)}. ` +
        (url === LOCAL_DATABASE_URL
          ? 'Start it with `pnpm --filter @jdevel/switchyard-api db:up`, or set DATABASE_URL.'
          : 'Check DATABASE_URL and that the database is running.'),
      { cause: error },
    );
  }
  return db;
}

/** Errors from failing to open a connection, as opposed to a migration that failed. */
const CONNECTION_ERRORS = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT']);

function isConnectionError(error: unknown): boolean {
  for (
    let current = error;
    current instanceof Object;
    current = (current as { cause?: unknown }).cause
  ) {
    if (current instanceof AggregateError && current.errors.some(isConnectionError)) {
      return true;
    }
    if (
      'code' in current &&
      typeof current.code === 'string' &&
      CONNECTION_ERRORS.has(current.code)
    ) {
      return true;
    }
  }
  return false;
}

/** A connection URL that is safe to log. */
export function redactPassword(url: string): string {
  return url.replace(/(\/\/[^:/@]+:)[^@]*@/, '$1****@');
}
