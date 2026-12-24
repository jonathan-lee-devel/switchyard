import { PGlite } from '@electric-sql/pglite';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  type CreateFlagDto,
  type TargetingStrategyDto,
  toFlagConfig,
} from '@jdevel/switchyard-common';
import { createTestDatabase } from '../../test/test-database.js';
import { ProjectsService } from '../projects/projects.service.js';
import { UserAttributesService } from '../user-attributes/user-attributes.service.js';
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

/** Targeting with a rule for each of `attributes`. */
function targeting(...attributes: string[]): TargetingStrategyDto {
  return {
    kind: 'targeting',
    rules: attributes.map((attribute) => ({
      attribute,
      operator: 'is-one-of',
      values: ['pro'],
      serve: true,
    })),
    fallthrough: false,
  };
}

describe('FlagsService', () => {
  let client: PGlite;
  let service: FlagsService;
  let events: FlagEvents;
  let projects: ProjectsService;
  let userAttributes: UserAttributesService;

  beforeEach(async () => {
    client = new PGlite();
    events = new FlagEvents();
    const db = await createTestDatabase(client);
    service = new FlagsService(db, events);
    projects = new ProjectsService(db);
    userAttributes = new UserAttributesService(db);
    await projects.create({ key: 'web', name: 'Web' });
  });

  /** The dark-mode flag's strategy in `environment`. */
  const strategyIn = async (environment: string) =>
    (await service.get('web', 'dark-mode')).environments[environment]?.strategy;

  /** Targets the dark-mode flag in production by `attributes`. */
  const target = (...attributes: string[]) =>
    service.update('web', 'dark-mode', {
      environment: 'production',
      strategy: targeting(...attributes),
    });

  afterEach(() => client.close());

  describe('create', () => {
    it('creates a flag in every environment, on only where asked', async () => {
      const flag = await service.create('web', darkMode);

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
      const flag = await service.create('web', heroCopy);

      expect(flag.values).toEqual(['control', 'short', 'long']);
      expect(flag.environments['staging']?.strategy).toEqual({ kind: 'everyone', serve: 'short' });
    });

    it('refuses a key that is taken', async () => {
      await service.create('web', darkMode);

      await expect(service.create('web', darkMode)).rejects.toThrow(ConflictException);
    });

    it('refuses an environment that does not exist, and creates nothing', async () => {
      await expect(service.create('web', { ...darkMode, enabledIn: ['qa'] })).rejects.toThrow(
        'There is no environment "qa".',
      );
      expect(await service.list('web')).toEqual([]);
    });
  });

  it('lists flags oldest first and reads one by key', async () => {
    await service.create('web', darkMode);
    await service.create('web', heroCopy);

    expect((await service.list('web')).map((flag) => flag.key)).toEqual(['dark-mode', 'hero-copy']);
    expect((await service.get('web', 'hero-copy')).name).toBe('Hero copy');
    await expect(service.get('web', 'nope')).rejects.toThrow(NotFoundException);
  });

  describe('snapshot', () => {
    it("matches each flag's toFlagConfig in the environment, oldest first", async () => {
      await service.create('web', darkMode);
      await service.create('web', heroCopy);
      await service.update('web', 'dark-mode', { environment: 'staging', killed: true });
      await service.update('web', 'hero-copy', {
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

      const snapshot = await service.snapshot('web', 'staging');

      expect(snapshot).toEqual({
        project: 'web',
        environment: 'staging',
        flags: (await service.list('web')).map((flag) => toFlagConfig(flag, 'staging')),
      });
      expect(snapshot.flags.map((flag) => [flag.key, flag.killed, flag.enabled])).toEqual([
        ['dark-mode', true, false],
        ['hero-copy', false, true],
      ]);
    });

    it('is empty for an environment that does not exist', async () => {
      await service.create('web', darkMode);

      expect(await service.snapshot('web', 'qa')).toEqual({
        project: 'web',
        environment: 'qa',
        flags: [],
      });
    });
  });

  describe('update', () => {
    beforeEach(async () => {
      await service.create('web', darkMode);
      await service.create('web', heroCopy);
    });

    it('changes one environment and stamps the flag', async () => {
      const before = await service.get('web', 'dark-mode');

      const flag = await service.update('web', 'dark-mode', {
        environment: 'production',
        enabled: true,
        strategy: {
          kind: 'rollout',
          serve: true,
          bucketBy: 'userId',
          steps: [{ percentage: 10, startsAt: '2026-12-14T00:00:00.000Z' }],
        },
      });

      expect(flag.environments['production']).toMatchObject({
        enabled: true,
        strategy: { kind: 'rollout', pausedAt: null },
      });
      expect(flag.environments['staging']).toEqual(before.environments['staging']);
      expect(Date.parse(flag.updatedAt)).toBeGreaterThanOrEqual(Date.parse(before.updatedAt));
      expect(await service.get('web', 'dark-mode')).toEqual(flag);
    });

    it('pulls the kill switch, keeps the first kill time, and restores', async () => {
      const killed = await service.update('web', 'dark-mode', {
        environment: 'staging',
        killed: true,
      });
      const killedAt = killed.environments['staging']?.killedAt;
      expect(killedAt).toEqual(expect.any(String));

      const again = await service.update('web', 'dark-mode', {
        environment: 'staging',
        killed: true,
      });
      expect(again.environments['staging']?.killedAt).toBe(killedAt);

      const restored = await service.update('web', 'dark-mode', {
        environment: 'staging',
        killed: false,
      });
      expect(restored.environments['staging']?.killedAt).toBeNull();
    });

    it('refuses an attribute the project does not list, and changes nothing', async () => {
      // Names are case-sensitive, as they are when a flag is evaluated.
      await expect(target('userId', 'userid')).rejects.toThrow(
        new BadRequestException(
          'The project has no user attribute "userid". Add it under User attributes first.',
        ),
      );
      expect(await strategyIn('production')).toEqual({ kind: 'everyone', serve: true });

      await userAttributes.create('web', { name: 'plan', description: '', values: [] });
      await target('userId', 'plan');
      expect((await strategyIn('production'))?.kind).toBe('targeting');
    });

    describe('pausing a rollout', () => {
      const HOUR = 3_600_000;
      const T0 = Date.parse('2026-12-20T00:00:00.000Z');
      const at = (hours: number) => new Date(T0 + hours * HOUR).toISOString();
      const steps = [
        { percentage: 10, startsAt: at(0) },
        { percentage: 50, startsAt: at(10) },
      ];

      beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(T0 + HOUR);
        await service.update('web', 'dark-mode', {
          environment: 'production',
          strategy: { kind: 'rollout', serve: true, bucketBy: 'userId', steps },
        });
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('stamps when it was paused, and keeps that time if paused again', async () => {
        vi.setSystemTime(T0 + 2 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: true });
        vi.setSystemTime(T0 + 3 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: true });

        expect(await strategyIn('production')).toMatchObject({ pausedAt: at(2), steps });
      });

      it('moves the steps that had not started when it resumes', async () => {
        vi.setSystemTime(T0 + 2 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: true });
        vi.setSystemTime(T0 + 5 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: false });

        expect(await strategyIn('production')).toEqual({
          kind: 'rollout',
          serve: true,
          bucketBy: 'userId',
          pausedAt: null,
          steps: [steps[0], { percentage: 50, startsAt: at(13) }],
        });
      });

      it('keeps a new schedule for a paused rollout paused, from now', async () => {
        await userAttributes.create('web', { name: 'email', description: '', values: [] });
        vi.setSystemTime(T0 + 2 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: true });
        vi.setSystemTime(T0 + 4 * HOUR);
        await service.update('web', 'dark-mode', {
          environment: 'production',
          strategy: { kind: 'rollout', serve: true, bucketBy: 'email', steps },
        });

        expect(await strategyIn('production')).toMatchObject({
          bucketBy: 'email',
          pausedAt: at(4),
        });
      });

      it('refuses to pause a strategy that is not a rollout', async () => {
        await expect(
          service.update('web', 'dark-mode', { environment: 'staging', paused: true }),
        ).rejects.toThrow(new BadRequestException('Only a rollout can be paused.'));
      });

      it('sends the paused rollout to apps', async () => {
        vi.setSystemTime(T0 + 2 * HOUR);
        await service.update('web', 'dark-mode', { environment: 'production', paused: true });

        const snapshot = await service.snapshot('web', 'production');
        const config = snapshot.flags.find((flag) => flag.key === 'dark-mode');
        expect(config?.strategy).toMatchObject({ kind: 'rollout', pausedAt: at(2) });
      });
    });

    it('refuses a strategy that serves a value the flag does not have', async () => {
      await expect(
        service.update('web', 'hero-copy', {
          environment: 'production',
          strategy: { kind: 'everyone', serve: 'medium' },
        }),
      ).rejects.toThrow('The flag has no value "medium".');
    });

    it('changes the values of a variant flag', async () => {
      const flag = await service.update('web', 'hero-copy', {
        environment: 'production',
        values: ['control', 'short', 'medium'],
      });

      expect(flag.values).toEqual(['control', 'short', 'medium']);
    });

    it('will not drop a value another environment still serves', async () => {
      await expect(
        service.update('web', 'hero-copy', {
          environment: 'production',
          values: ['control', 'long'],
        }),
      ).rejects.toThrow('The flag has no value "short". development still serves it.');
    });

    it('only lets variant flags change values', async () => {
      await expect(
        service.update('web', 'dark-mode', { environment: 'production', values: ['a', 'b'] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses unknown flags and environments', async () => {
      await expect(service.update('web', 'nope', { environment: 'production' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.update('web', 'dark-mode', { environment: 'qa' })).rejects.toThrow(
        'There is no environment "qa".',
      );
    });
  });

  describe('projects', () => {
    beforeEach(async () => {
      await projects.create({ key: 'mobile', name: 'Mobile' });
    });

    it("keeps each project's flags apart, even under the same key", async () => {
      await service.create('web', darkMode);
      await service.create('mobile', { ...darkMode, enabledIn: [] });
      await service.update('mobile', 'dark-mode', { environment: 'staging', killed: true });
      await service.create('mobile', heroCopy);

      expect((await service.list('web')).map((flag) => flag.key)).toEqual(['dark-mode']);
      expect((await service.get('web', 'dark-mode')).environments['staging']?.killedAt).toBeNull();
      expect((await service.snapshot('web', 'development')).flags).toEqual([
        expect.objectContaining({ key: 'dark-mode', enabled: true }),
      ]);
      expect((await service.snapshot('mobile', 'development')).flags).toEqual([
        expect.objectContaining({ key: 'dark-mode', enabled: false }),
        expect.objectContaining({ key: 'hero-copy' }),
      ]);
      await expect(service.get('web', 'hero-copy')).rejects.toThrow(NotFoundException);

      await service.removeFromEnvironment('mobile', 'dark-mode', 'development');
      expect(Object.keys((await service.get('web', 'dark-mode')).environments)).toHaveLength(3);
    });

    it("creates a flag only in its own project's environments", async () => {
      await service.create('mobile', darkMode);

      expect(Object.keys((await service.get('mobile', 'dark-mode')).environments)).toEqual([
        'development',
        'staging',
        'production',
      ]);
    });

    it('answers not found for a project that does not exist', async () => {
      const noProject = new NotFoundException('There is no project "nope".');

      await expect(service.list('nope')).rejects.toThrow(noProject);
      await expect(service.get('nope', 'dark-mode')).rejects.toThrow(noProject);
      await expect(service.create('nope', darkMode)).rejects.toThrow(noProject);
      await expect(service.update('nope', 'dark-mode', { environment: 'staging' })).rejects.toThrow(
        noProject,
      );
      await expect(service.removeFromEnvironment('nope', 'dark-mode', 'staging')).rejects.toThrow(
        noProject,
      );
    });

    it('goes with its project', async () => {
      await service.create('web', darkMode);
      await service.create('mobile', darkMode);

      await projects.remove('web');

      expect((await service.list('mobile')).map((flag) => flag.key)).toEqual(['dark-mode']);
      expect((await service.snapshot('web', 'development')).flags).toEqual([]);
    });
  });

  describe('removeFromEnvironment', () => {
    let removals: FlagRemoval[];

    beforeEach(async () => {
      await service.create('web', darkMode);
      removals = [];
      events.events$.subscribe((event) => {
        if (event.kind === 'removed') {
          removals.push(event.removal);
        }
      });
    });

    it('takes the flag out of one environment and announces it', async () => {
      await service.removeFromEnvironment('web', 'dark-mode', 'staging');

      expect(Object.keys((await service.get('web', 'dark-mode')).environments)).toEqual([
        'development',
        'production',
      ]);
      expect((await service.snapshot('web', 'staging')).flags).toEqual([]);
      expect(removals).toEqual([{ project: 'web', key: 'dark-mode', environment: 'staging' }]);
    });

    it('deletes the flag once no environment has it', async () => {
      await service.removeFromEnvironment('web', 'dark-mode', 'development');
      await service.removeFromEnvironment('web', 'dark-mode', 'staging');
      await service.removeFromEnvironment('web', 'dark-mode', 'production');

      await expect(service.get('web', 'dark-mode')).rejects.toThrow(NotFoundException);
      await service.create('web', darkMode);
    });

    it('refuses a flag that is not in the environment, and announces nothing', async () => {
      await service.removeFromEnvironment('web', 'dark-mode', 'staging');
      removals = [];

      await expect(service.removeFromEnvironment('web', 'dark-mode', 'staging')).rejects.toThrow(
        'The flag "dark-mode" is not in the environment "staging".',
      );
      await expect(service.update('web', 'dark-mode', { environment: 'staging' })).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.removeFromEnvironment('web', 'dark-mode', 'qa')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.removeFromEnvironment('web', 'nope', 'staging')).rejects.toThrow(
        NotFoundException,
      );
      expect(removals).toEqual([]);
    });
  });
});
