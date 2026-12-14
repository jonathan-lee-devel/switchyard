import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { type Database, MIGRATIONS_FOLDER } from '../src/database/database.js';

/**
 * A fresh in-process Postgres (PGlite) with the API's migrations applied. Pass the
 * client to close it yourself; an app's DrizzleModule closes it on shutdown.
 */
export async function createTestDatabase(client = new PGlite()): Promise<Database> {
  const db = drizzle({ client });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
