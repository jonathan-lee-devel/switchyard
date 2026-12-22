import { PGlite } from '@electric-sql/pglite';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { CreateEnvironmentDto } from '@jdevel/switchyard-common';
import { createTestDatabase } from '../../test/test-database.js';
import { FlagEvents } from '../flags/flag-events.js';
import { FlagsService } from '../flags/flags.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import type { EnvironmentRef } from './environments.service.js';
import { EnvironmentsService } from './environments.service.js';

const qa: CreateEnvironmentDto = { key: 'qa', name: 'QA', production: false, copyFrom: null };

describe('EnvironmentsService', () => {
  let client: PGlite;
  let service: EnvironmentsService;
  let flags: FlagsService;
  let projects: ProjectsService;

  beforeEach(async () => {
    client = new PGlite();
    const db = await createTestDatabase(client);
    service = new EnvironmentsService(db);
    projects = new ProjectsService(db);
    await projects.create({ key: 'web', name: 'Web' });
    flags = new FlagsService(db, new FlagEvents());

    await flags.create('web', {
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean',
      enabledIn: ['staging'],
    });
    await flags.create('web', {
      key: 'hero-copy',
      name: 'Hero copy',
      description: '',
      type: 'variants',
      values: ['control', 'short'],
      enabledIn: [],
    });
  });

  afterEach(() => client.close());

  describe('create', () => {
    it('adds the environment last, with no flags in it', async () => {
      expect(await service.create('web', { ...qa, production: true })).toEqual({
        key: 'qa',
        name: 'QA',
        production: true,
      });

      expect((await service.list('web')).map((env) => env.key)).toEqual([
        'development',
        'staging',
        'production',
        'qa',
      ]);
      for (const flag of await flags.list('web')) {
        expect(flag.environments).not.toHaveProperty('qa');
      }
      expect((await flags.snapshot('web', 'qa')).flags).toEqual([]);
    });

    it('copies every flag state from another environment', async () => {
      await flags.update('web', 'dark-mode', {
        environment: 'staging',
        killed: true,
        strategy: { kind: 'targeting', rules: [], fallthrough: true },
      });

      await service.create('web', { ...qa, copyFrom: 'staging' });

      const staging = (await flags.get('web', 'dark-mode')).environments['staging'];
      expect((await flags.get('web', 'dark-mode')).environments['qa']).toEqual(staging);
      expect(staging?.killedAt).not.toBeNull();
    });

    it('refuses a key that is taken', async () => {
      await expect(service.create('web', { ...qa, key: 'staging' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('refuses to copy an environment that does not exist, and creates nothing', async () => {
      await expect(service.create('web', { ...qa, copyFrom: 'nope' })).rejects.toThrow(
        BadRequestException,
      );
      expect(await service.exists('web', 'qa')).toBe(false);
    });
  });

  describe('projects', () => {
    beforeEach(async () => {
      await projects.create({ key: 'mobile', name: 'Mobile' });
    });

    it("keeps each project's environments apart, even under the same key", async () => {
      await service.create('mobile', qa);
      await service.remove('mobile', 'staging');

      expect((await service.list('web')).map((env) => env.key)).toEqual([
        'development',
        'staging',
        'production',
      ]);
      expect((await service.list('mobile')).map((env) => env.key)).toEqual([
        'development',
        'production',
        'qa',
      ]);
      expect(Object.keys((await flags.get('web', 'dark-mode')).environments)).toEqual([
        'development',
        'staging',
        'production',
      ]);
    });

    it("copies only from the project's own environments", async () => {
      await service.create('web', { ...qa, copyFrom: null });

      await expect(
        service.create('mobile', { ...qa, key: 'qa-2', copyFrom: 'qa' }),
      ).rejects.toThrow('There is no environment "qa" to copy.');
    });

    it('answers not found for a project that does not exist', async () => {
      const noProject = new NotFoundException('There is no project "nope".');

      await expect(service.list('nope')).rejects.toThrow(noProject);
      await expect(service.create('nope', qa)).rejects.toThrow(noProject);
      await expect(service.remove('nope', 'staging')).rejects.toThrow(noProject);
    });
  });

  describe('remove', () => {
    it("deletes the environment and every flag's state in it, then announces it", async () => {
      const removed: EnvironmentRef[] = [];
      service.removed$.subscribe((key) => removed.push(key));

      await service.remove('web', 'staging');

      expect(await service.exists('web', 'staging')).toBe(false);
      expect(Object.keys((await flags.get('web', 'dark-mode')).environments)).toEqual([
        'development',
        'production',
      ]);
      expect(removed).toEqual([{ project: 'web', environment: 'staging' }]);
    });

    it('deletes the flags that were in no other environment', async () => {
      await flags.removeFromEnvironment('web', 'dark-mode', 'development');
      await flags.removeFromEnvironment('web', 'dark-mode', 'production');

      await service.remove('web', 'staging');

      expect((await flags.list('web')).map((flag) => flag.key)).toEqual(['hero-copy']);
    });

    it('creates nothing in an environment copied from an empty one', async () => {
      await service.create('web', qa);
      await service.create('web', { ...qa, key: 'qa-2', copyFrom: 'qa' });

      expect((await flags.snapshot('web', 'qa-2')).flags).toEqual([]);
    });

    it('answers not found for an unknown key', async () => {
      await expect(service.remove('web', 'nope')).rejects.toThrow(NotFoundException);
    });
  });
});
