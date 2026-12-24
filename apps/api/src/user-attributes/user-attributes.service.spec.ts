import { PGlite } from '@electric-sql/pglite';
import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  type CreateUserAttributeDto,
  DEFAULT_USER_ATTRIBUTES,
  type FlagStrategyInputDto,
} from '@jdevel/switchyard-common';
import { createTestDatabase } from '../../test/test-database.js';
import { FlagEvents } from '../flags/flag-events.js';
import { FlagsService } from '../flags/flags.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { UserAttributesService } from './user-attributes.service.js';

const plan: CreateUserAttributeDto = {
  name: 'plan',
  description: 'Billing plan, from the plan claim',
  values: ['free', 'pro'],
};

const targetPlan: FlagStrategyInputDto = {
  kind: 'targeting',
  rules: [{ attribute: 'plan', operator: 'is-one-of', values: ['pro'], serve: true }],
  fallthrough: false,
};

describe('UserAttributesService', () => {
  let client: PGlite;
  let service: UserAttributesService;
  let flags: FlagsService;

  const names = async (project: string) => (await service.list(project)).map((attr) => attr.name);

  const setStrategy = (environment: string, strategy: FlagStrategyInputDto) =>
    flags.update('web', 'dark-mode', { environment, strategy });

  beforeEach(async () => {
    client = new PGlite();
    const db = await createTestDatabase(client);
    service = new UserAttributesService(db);
    flags = new FlagsService(db, new FlagEvents());
    const projects = new ProjectsService(db);
    await projects.create({ key: 'web', name: 'Web' });
    await projects.create({ key: 'mobile', name: 'Mobile' });
    await flags.create('web', {
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean',
      enabledIn: [],
    });
  });

  afterEach(() => client.close());

  it('starts a project with the default attributes', async () => {
    expect(await service.list('web')).toEqual(DEFAULT_USER_ATTRIBUTES);
  });

  it('adds an attribute to one project only, after its others', async () => {
    expect(await service.create('web', plan)).toEqual(plan);

    expect(await names('web')).toEqual(['userId', 'plan']);
    expect(await names('mobile')).toEqual(['userId']);
  });

  it('refuses a name that is taken, but not one that differs in case', async () => {
    await service.create('web', plan);

    await expect(service.create('web', plan)).rejects.toThrow(
      new ConflictException('The project already has a user attribute "plan".'),
    );
    await service.create('web', { ...plan, name: 'Plan' });
    expect(await names('web')).toEqual(['userId', 'plan', 'Plan']);
  });

  it('changes the description and known values', async () => {
    await service.create('web', plan);

    const change = { description: 'Billing plan', values: ['free', 'pro', 'enterprise'] };
    expect(await service.update('web', 'plan', change)).toEqual({ name: 'plan', ...change });
  });

  it('answers not found for a project or attribute that does not exist', async () => {
    const change = { description: '', values: [] };

    await expect(service.list('nope')).rejects.toThrow('There is no project "nope".');
    await expect(service.create('nope', plan)).rejects.toThrow('There is no project "nope".');
    await expect(service.update('nope', 'plan', change)).rejects.toThrow(
      'There is no project "nope".',
    );
    await expect(service.update('web', 'plan', change)).rejects.toThrow(
      new NotFoundException('The project has no user attribute "plan".'),
    );
    await expect(service.remove('web', 'plan')).rejects.toThrow(NotFoundException);
  });

  describe('remove', () => {
    beforeEach(() => service.create('web', plan));

    it('deletes an attribute no flag uses', async () => {
      await service.remove('web', 'plan');

      expect(await names('web')).toEqual(['userId']);
    });

    it('refuses while a flag uses it in any environment, and allows it after', async () => {
      await setStrategy('staging', targetPlan);

      await expect(service.remove('web', 'plan')).rejects.toThrow(
        new ConflictException('Flags still use "plan": dark-mode. Take it out of them first.'),
      );
      expect(await names('web')).toEqual(['userId', 'plan']);

      await setStrategy('staging', { kind: 'everyone', serve: true });
      await service.remove('web', 'plan');
      expect(await names('web')).toEqual(['userId']);
    });

    it('counts bucketing by it as using it', async () => {
      await setStrategy('production', {
        kind: 'rollout',
        serve: true,
        steps: [{ percentage: 10, startsAt: '2026-12-01T00:00:00.000Z' }],
        bucketBy: 'userId',
      });

      await expect(service.remove('web', 'userId')).rejects.toThrow(ConflictException);
    });

    it("ignores another project's flags", async () => {
      await setStrategy('staging', targetPlan);
      await service.create('mobile', plan);

      await service.remove('mobile', 'plan');

      expect(await names('mobile')).toEqual(['userId']);
    });
  });
});
