import { PGlite } from '@electric-sql/pglite';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { type CreateFlagDto, toFlagConfig } from '@switchyard/common';
import { createTestDatabase } from '../../test/test-database.js';
import { FlagEvents, type FlagRemoval } from './flag-events.js';
import { FlagsService } from './flags.service.js';

const darkMode: CreateFlagDto = {
  key: 'dark-mode',
  name: 'Dark mode',
  description: 'Dark theme for the dashboard.',
  type: 'boolean',
  enabledIn: ['development'],
};

const heroCopy: CreateFlagDto = {
  key: 'hero-copy',
  name: 'Hero copy',
  description: '',
  type: 'variants',
  values: ['control', 'short', 'long'],
  enabledIn: [],
};

describe('FlagsService', () => {
  let client: PGlite;
  let service: FlagsService;
  let events: FlagEvents;

  beforeEach(async () => {
    client = new PGlite();
    events = new FlagEvents();
    service = new FlagsService(await createTestDatabase(client), events);
  });

  afterEach(() => client.close());

  describe('create', () => {
    it('creates a flag in every environment, on only where asked', async () => {
      const flag = await service.create(darkMode);

      expect(flag).toMatchObject({ key: 'dark-mode', type: 'boolean', values: [false, true] });
      expect(Object.keys(flag.environments)).toEqual(['development', 'staging', 'production']);
      expect(flag.environments['development']).toEqual({
        enabled: true,
        killedAt: null,
        strategy: { kind: 'everyone', serve: true },
      });
      expect(flag.environments['production']?.enabled).toBe(false);
      expect(flag.createdAt).toBe(flag.updatedAt);
    });

    it('serves the first non-control value of a variant flag when on', async () => {
      const flag = await service.create(heroCopy);

      expect(flag.values).toEqual(['control', 'short', 'long']);
      expect(flag.environments['staging']?.strategy).toEqual({ kind: 'everyone', serve: 'short' });
    });

    it('refuses a key that is taken', async () => {
      await service.create(darkMode);

      await expect(service.create(darkMode)).rejects.toThrow(ConflictException);
    });

    it('refuses an environment that does not exist, and creates nothing', async () => {
      await expect(service.create({ ...darkMode, enabledIn: ['qa'] })).rejects.toThrow(
        'There is no environment "qa".',
      );
      expect(await service.list()).toEqual([]);
    });
  });

  it('lists flags oldest first and reads one by key', async () => {
    await service.create(darkMode);
    await service.create(heroCopy);

    expect((await service.list()).map((flag) => flag.key)).toEqual(['dark-mode', 'hero-copy']);
    expect((await service.get('hero-copy')).name).toBe('Hero copy');
    await expect(service.get('nope')).rejects.toThrow(NotFoundException);
  });

  describe('snapshot', () => {
    it("matches each flag's toFlagConfig in the environment, oldest first", async () => {
      await service.create(darkMode);
      await service.create(heroCopy);
      await service.update('dark-mode', { environment: 'staging', killed: true });
      await service.update('hero-copy', {
        environment: 'staging',
        enabled: true,
        strategy: {
          kind: 'ab-test',
          variants: [
            { value: 'control', weight: 50 },
            { value: 'long', weight: 50 },
          ],
          bucketBy: 'userId',
          startedAt: '2026-12-19T00:00:00.000Z',
        },
      });

      const snapshot = await service.snapshot('staging');

      expect(snapshot).toEqual({
        environment: 'staging',
        flags: (await service.list()).map((flag) => toFlagConfig(flag, 'staging')),
      });
      expect(snapshot.flags.map((flag) => [flag.key, flag.killed, flag.enabled])).toEqual([
        ['dark-mode', true, false],
        ['hero-copy', false, true],
      ]);
    });

    it('is empty for an environment that does not exist', async () => {
      await service.create(darkMode);

      expect(await service.snapshot('qa')).toEqual({ environment: 'qa', flags: [] });
    });
  });

  describe('update', () => {
    beforeEach(async () => {
      await service.create(darkMode);
      await service.create(heroCopy);
    });

    it('changes one environment and stamps the flag', async () => {
      const before = await service.get('dark-mode');

      const flag = await service.update('dark-mode', {
        environment: 'production',
        enabled: true,
        strategy: {
          kind: 'rollout',
          serve: true,
          bucketBy: 'userId',
          paused: false,
          steps: [{ percentage: 10, startsAt: '2026-12-14T00:00:00.000Z' }],
        },
      });

      expect(flag.environments['production']).toMatchObject({
        enabled: true,
        strategy: { kind: 'rollout' },
      });
      expect(flag.environments['staging']).toEqual(before.environments['staging']);
      expect(Date.parse(flag.updatedAt)).toBeGreaterThanOrEqual(Date.parse(before.updatedAt));
      expect(await service.get('dark-mode')).toEqual(flag);
    });

    it('pulls the kill switch, keeps the first kill time, and restores', async () => {
      const killed = await service.update('dark-mode', { environment: 'staging', killed: true });
      const killedAt = killed.environments['staging']?.killedAt;
      expect(killedAt).toEqual(expect.any(String));

      const again = await service.update('dark-mode', { environment: 'staging', killed: true });
      expect(again.environments['staging']?.killedAt).toBe(killedAt);

      const restored = await service.update('dark-mode', { environment: 'staging', killed: false });
      expect(restored.environments['staging']?.killedAt).toBeNull();
    });

    it('refuses a strategy that serves a value the flag does not have', async () => {
      await expect(
        service.update('hero-copy', {
          environment: 'production',
          strategy: { kind: 'everyone', serve: 'medium' },
        }),
      ).rejects.toThrow('The flag has no value "medium".');
    });

    it('changes the values of a variant flag', async () => {
      const flag = await service.update('hero-copy', {
        environment: 'production',
        values: ['control', 'short', 'medium'],
      });

      expect(flag.values).toEqual(['control', 'short', 'medium']);
    });

    it('will not drop a value another environment still serves', async () => {
      await expect(
        service.update('hero-copy', { environment: 'production', values: ['control', 'long'] }),
      ).rejects.toThrow('The flag has no value "short". development still serves it.');
    });

    it('only lets variant flags change values', async () => {
      await expect(
        service.update('dark-mode', { environment: 'production', values: ['a', 'b'] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses unknown flags and environments', async () => {
      await expect(service.update('nope', { environment: 'production' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.update('dark-mode', { environment: 'qa' })).rejects.toThrow(
        'There is no environment "qa".',
      );
    });
  });

  describe('removeFromEnvironment', () => {
    let removals: FlagRemoval[];

    beforeEach(async () => {
      await service.create(darkMode);
      removals = [];
      events.events$.subscribe((event) => {
        if (event.kind === 'removed') {
          removals.push(event.removal);
        }
      });
    });

    it('takes the flag out of one environment and announces it', async () => {
      await service.removeFromEnvironment('dark-mode', 'staging');

      expect(Object.keys((await service.get('dark-mode')).environments)).toEqual([
        'development',
        'production',
      ]);
      expect((await service.snapshot('staging')).flags).toEqual([]);
      expect(removals).toEqual([{ key: 'dark-mode', environment: 'staging' }]);
    });

    it('deletes the flag once no environment has it', async () => {
      await service.removeFromEnvironment('dark-mode', 'development');
      await service.removeFromEnvironment('dark-mode', 'staging');
      await service.removeFromEnvironment('dark-mode', 'production');

      await expect(service.get('dark-mode')).rejects.toThrow(NotFoundException);
      await service.create(darkMode);
    });

    it('refuses a flag that is not in the environment, and announces nothing', async () => {
      await service.removeFromEnvironment('dark-mode', 'staging');
      removals = [];

      await expect(service.removeFromEnvironment('dark-mode', 'staging')).rejects.toThrow(
        'The flag "dark-mode" is not in the environment "staging".',
      );
      await expect(service.update('dark-mode', { environment: 'staging' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.removeFromEnvironment('dark-mode', 'qa')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.removeFromEnvironment('nope', 'staging')).rejects.toThrow(
        NotFoundException,
      );
      expect(removals).toEqual([]);
    });
  });
});
