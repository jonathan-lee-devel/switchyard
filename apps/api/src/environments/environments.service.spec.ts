import { PGlite } from '@electric-sql/pglite';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { CreateEnvironmentDto } from '@switchyard/common';
import { createTestDatabase } from '../../test/test-database.js';
import { FlagEvents } from '../flags/flag-events.js';
import { FlagsService } from '../flags/flags.service.js';
import { EnvironmentsService } from './environments.service.js';

const qa: CreateEnvironmentDto = { key: 'qa', name: 'QA', production: false, copyFrom: null };

describe('EnvironmentsService', () => {
  let client: PGlite;
  let service: EnvironmentsService;
  let flags: FlagsService;

  beforeEach(async () => {
    client = new PGlite();
    const db = await createTestDatabase(client);
    service = new EnvironmentsService(db);
    flags = new FlagsService(db, new FlagEvents());

    await flags.create({
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean',
      enabledIn: ['staging'],
    });
    await flags.create({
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
    it('adds the environment last, with every flag off in it', async () => {
      expect(await service.create({ ...qa, production: true })).toEqual({
        key: 'qa',
        name: 'QA',
        production: true,
      });

      expect((await service.list()).map((env) => env.key)).toEqual([
        'development',
        'staging',
        'production',
        'qa',
      ]);
      const [darkMode, heroCopy] = await flags.list();
      expect(darkMode?.environments['qa']).toEqual({
        enabled: false,
        killedAt: null,
        strategy: { kind: 'everyone', serve: true },
      });
      expect(heroCopy?.environments['qa']?.strategy).toEqual({ kind: 'everyone', serve: 'short' });
    });

    it('copies every flag state from another environment', async () => {
      await flags.update('dark-mode', {
        environment: 'staging',
        killed: true,
        strategy: { kind: 'targeting', rules: [], fallthrough: true },
      });

      await service.create({ ...qa, copyFrom: 'staging' });

      const staging = (await flags.get('dark-mode')).environments['staging'];
      expect((await flags.get('dark-mode')).environments['qa']).toEqual(staging);
      expect(staging?.killedAt).not.toBeNull();
    });

    it('refuses a key that is taken', async () => {
      await expect(service.create({ ...qa, key: 'staging' })).rejects.toThrow(ConflictException);
    });

    it('refuses to copy an environment that does not exist, and creates nothing', async () => {
      await expect(service.create({ ...qa, copyFrom: 'nope' })).rejects.toThrow(
        BadRequestException,
      );
      expect(await service.exists('qa')).toBe(false);
    });
  });

  describe('remove', () => {
    it("deletes the environment and every flag's state in it, then announces it", async () => {
      const removed: string[] = [];
      service.removed$.subscribe((key) => removed.push(key));

      await service.remove('staging');

      expect(await service.exists('staging')).toBe(false);
      expect(Object.keys((await flags.get('dark-mode')).environments)).toEqual([
        'development',
        'production',
      ]);
      expect(removed).toEqual(['staging']);
    });

    it('answers not found for an unknown key', async () => {
      await expect(service.remove('nope')).rejects.toThrow(NotFoundException);
    });
  });
});
