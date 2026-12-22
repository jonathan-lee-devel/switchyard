import { PGlite } from '@electric-sql/pglite';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DEFAULT_ENVIRONMENTS, type ProjectDto } from '@jdevel/switchyard-common';
import { eq } from 'drizzle-orm';
import { createTestDatabase } from '../../test/test-database.js';
import type { Database } from '../database/database.js';
import { projects } from '../database/schema.js';
import { EnvironmentsService } from '../environments/environments.service.js';
import { FlagEvents } from '../flags/flag-events.js';
import { FlagsService } from '../flags/flags.service.js';
import { SdkKeysService } from '../sdk-keys/sdk-keys.service.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService', () => {
  let client: PGlite;
  let db: Database;
  let service: ProjectsService;
  let environments: EnvironmentsService;
  let flags: FlagsService;
  let sdkKeys: SdkKeysService;

  beforeEach(async () => {
    client = new PGlite();
    db = await createTestDatabase(client);
    service = new ProjectsService(db);
    environments = new EnvironmentsService(db);
    flags = new FlagsService(db, new FlagEvents());
    sdkKeys = new SdkKeysService(db);
  });

  afterEach(() => client.close());

  it('starts with no projects', async () => {
    expect(await service.list()).toEqual([]);
  });

  describe('create', () => {
    it('creates the project with the default environments', async () => {
      expect(await service.create({ key: 'web', name: 'Web' })).toEqual({
        key: 'web',
        name: 'Web',
        createdAt: expect.any(String),
        environments: [...DEFAULT_ENVIRONMENTS],
        flagCount: 0,
        sdkKeyCount: 0,
      } satisfies ProjectDto);
      expect(await environments.list('web')).toEqual(DEFAULT_ENVIRONMENTS);
    });

    it('refuses a key that is taken, and changes nothing', async () => {
      await service.create({ key: 'web', name: 'Web' });

      await expect(service.create({ key: 'web', name: 'Other' })).rejects.toThrow(
        new ConflictException('A project with the key "web" already exists.'),
      );
      expect((await service.get('web')).name).toBe('Web');
    });
  });

  it('lists projects by name, ignoring case, with their counts', async () => {
    await service.create({ key: 'web', name: 'web storefront' });
    await service.create({ key: 'admin', name: 'Admin' });
    await service.create({ key: 'mobile', name: 'Mobile' });
    await environments.create('mobile', {
      key: 'qa',
      name: 'QA',
      production: false,
      copyFrom: null,
    });
    await flags.create('mobile', {
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean',
      enabledIn: [],
    });
    await sdkKeys.create('mobile', 'qa', { name: 'Web app' });
    await sdkKeys.create('mobile', 'production', { name: 'Web app' });

    expect(
      (await service.list()).map((project) => [
        project.key,
        project.environments.map((env) => env.key),
        project.flagCount,
        project.sdkKeyCount,
      ]),
    ).toEqual([
      ['admin', ['development', 'staging', 'production'], 0, 0],
      ['mobile', ['development', 'staging', 'production', 'qa'], 1, 2],
      ['web', ['development', 'staging', 'production'], 0, 0],
    ]);
  });

  it('reads one project by key, and answers not found for another', async () => {
    const created = await service.create({ key: 'web', name: 'Web' });

    expect(await service.get('web')).toEqual(created);
    await expect(service.get('nope')).rejects.toThrow(
      new NotFoundException('There is no project "nope".'),
    );
  });

  it('renames a project', async () => {
    await service.create({ key: 'web', name: 'Web' });

    expect(await service.update('web', { name: 'Storefront' })).toMatchObject({
      key: 'web',
      name: 'Storefront',
    });
    await expect(service.update('nope', { name: 'Storefront' })).rejects.toThrow(NotFoundException);
  });

  describe('remove', () => {
    it('deletes the project and everything in it, then announces it', async () => {
      await service.create({ key: 'web', name: 'Web' });
      await service.create({ key: 'mobile', name: 'Mobile' });
      await flags.create('web', {
        key: 'dark-mode',
        name: 'Dark mode',
        description: '',
        type: 'boolean',
        enabledIn: ['staging'],
      });
      const removed: string[] = [];
      service.removed$.subscribe((key) => removed.push(key));

      await service.remove('web');

      expect(removed).toEqual(['web']);
      expect((await service.list()).map((project) => project.key)).toEqual(['mobile']);
      expect(await db.select().from(projects).where(eq(projects.key, 'web'))).toEqual([]);
      expect(await environments.exists('web', 'staging')).toBe(false);
      expect((await flags.snapshot('web', 'staging')).flags).toEqual([]);
      expect(await environments.list('mobile')).toHaveLength(3);
    });

    it('lets the key be used again', async () => {
      await service.create({ key: 'web', name: 'Web' });
      await service.remove('web');

      expect((await service.create({ key: 'web', name: 'Web again' })).environments).toHaveLength(
        3,
      );
    });

    it('answers not found for an unknown key, and announces nothing', async () => {
      const removed = vi.fn<(key: string) => void>();
      service.removed$.subscribe(removed);

      await expect(service.remove('nope')).rejects.toThrow(NotFoundException);
      expect(removed).not.toHaveBeenCalled();
    });
  });
});
