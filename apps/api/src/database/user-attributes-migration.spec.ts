import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { FlagStrategyDto } from '@jdevel/switchyard-common';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { UserAttributesService } from '../user-attributes/user-attributes.service.js';
import { MIGRATIONS_FOLDER } from './database.js';

/** The migration that lists attributes for projects from before there was a list. */
const MIGRATION = '20261224033103_user-attributes';

describe('user attributes migration', () => {
  let client: PGlite;
  let before: string;

  /** Puts a flag with `strategy` in one of the project's environments, as the old API did. */
  const addFlag = async (project: string, key: string, strategy: FlagStrategyDto) => {
    await client.query(
      `INSERT INTO flags (project_key, key, name, type, values, created_at, updated_at)
       VALUES ($1, $2, $2, 'boolean', '[false, true]', now(), now())`,
      [project, key],
    );
    await client.query(
      `INSERT INTO flag_states (project_key, flag_key, environment_key, strategy)
       VALUES ($1, $2, 'production', $3)`,
      [project, key, JSON.stringify(strategy)],
    );
  };

  beforeEach(async () => {
    client = new PGlite();
    before = await mkdtemp(join(tmpdir(), 'switchyard-migrations-'));
    const earlier = (await readdir(MIGRATIONS_FOLDER)).filter((name) => name < MIGRATION);
    await Promise.all(
      earlier.map((name) =>
        cp(join(MIGRATIONS_FOLDER, name), join(before, name), { recursive: true }),
      ),
    );
    await migrate(drizzle({ client }), { migrationsFolder: before });
    await client.exec(`
      INSERT INTO projects (key, name) VALUES ('busy', 'Busy'), ('quiet', 'Quiet');
      INSERT INTO environments (project_key, key, name, position)
      VALUES ('busy', 'production', 'Production', 0), ('quiet', 'production', 'Production', 0);
    `);
  });

  afterEach(async () => {
    await client.close();
    await rm(before, { recursive: true });
  });

  it('lists userId, then whatever each project already uses', async () => {
    await addFlag('busy', 'everyone', { kind: 'everyone', serve: true });
    await addFlag('busy', 'rollout', {
      kind: 'rollout',
      serve: true,
      steps: [{ percentage: 10, startsAt: '2026-12-01T00:00:00.000Z' }],
      bucketBy: 'orgId',
      pausedAt: null,
    });
    await addFlag('busy', 'targeting', {
      kind: 'targeting',
      rules: [
        { attribute: 'plan', operator: 'is-one-of', values: ['pro'], serve: true },
        { attribute: 'orgId', operator: 'is-one-of', values: ['1'], serve: true },
        { attribute: 'userId', operator: 'is-one-of', values: ['1'], serve: true },
      ],
      fallthrough: false,
    });

    const db = drizzle({ client });
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

    const service = new UserAttributesService(db);
    expect((await service.list('busy')).map((attr) => attr.name)).toEqual([
      'userId',
      'orgId',
      'plan',
    ]);
    expect(await service.list('quiet')).toEqual([
      { name: 'userId', description: 'A stable ID for each user', values: [] },
    ]);
  });
});
