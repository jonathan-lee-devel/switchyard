import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes a migration for schema changes; the API applies
// pending migrations when it starts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './drizzle',
});
