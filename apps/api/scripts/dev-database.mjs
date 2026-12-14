// Runs before `pnpm dev` starts the API: starts the local Postgres from the repository's
// docker-compose.yml, unless DATABASE_URL (in the environment or apps/api/.env) points
// at a different database. It never fails the dev run: without Docker the API starts
// anyway and says how to reach a database.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

// Matches LOCAL_DATABASE_URL in src/database/database.ts, which the API falls back to.
const LOCAL_DATABASE_URL = 'postgres://switchyard:switchyard@localhost:5432/switchyard';
const url = process.env.DATABASE_URL;

if (url && url !== LOCAL_DATABASE_URL) {
  console.log('[dev-database] DATABASE_URL points at another database; not starting Docker.');
} else {
  try {
    execFileSync(
      'docker',
      ['compose', '-f', '../../docker-compose.yml', 'up', '--detach', '--wait', 'postgres'],
      { stdio: 'inherit' },
    );
  } catch {
    console.warn(
      '[dev-database] Could not start the local Postgres with Docker. Start Docker and ' +
        'rerun pnpm dev, or set DATABASE_URL in apps/api/.env to another Postgres.',
    );
  }
}
