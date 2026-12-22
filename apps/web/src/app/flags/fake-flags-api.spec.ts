import { TestBed } from '@angular/core/testing';
import { SDK_KEY_PATTERN } from '@jdevel/switchyard-common';
import { firstValueFrom } from 'rxjs';
import { CLOCK } from '../clock';
import { FAKE_API_LATENCY_MS, FAKE_PROJECT, FakeFlagsApi } from './fake-flags-api';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const P = FAKE_PROJECT;

describe('FakeFlagsApi', () => {
  let api: FakeFlagsApi;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: CLOCK, useValue: () => NOW },
        { provide: FAKE_API_LATENCY_MS, useValue: 0 },
      ],
    });
    api = TestBed.inject(FakeFlagsApi);
  });

  it('lists the example flags in three environments', async () => {
    const environments = await firstValueFrom(api.listEnvironments(P));
    const flags = await firstValueFrom(api.listFlags(P));

    expect(environments.map((env) => env.key)).toEqual(['development', 'staging', 'production']);
    expect(flags.map((flag) => flag.key)).toContain('checkout-v2');
    expect(Object.keys(flags[0]?.environments ?? {})).toEqual([
      'development',
      'staging',
      'production',
    ]);
  });

  it('issues SDK keys in the API format, and revokes them only in their environment', async () => {
    const created = await firstValueFrom(api.createSdkKey(P, 'staging', { name: ' Web app ' }));

    expect(created).toMatchObject({ environment: 'staging', name: 'Web app', lastUsedAt: null });
    expect(created.key).toMatch(SDK_KEY_PATTERN);
    await expect(firstValueFrom(api.revokeSdkKey(P, 'production', created.id))).rejects.toThrow(
      `The environment "production" has no SDK key "${created.id}".`,
    );

    await firstValueFrom(api.revokeSdkKey(P, 'staging', created.id), { defaultValue: undefined });
    const staging = await firstValueFrom(api.listSdkKeys(P, 'staging'));
    expect(staging.map((key) => key.id)).not.toContain(created.id);
  });

  it("drops an environment's keys with it", async () => {
    await firstValueFrom(api.deleteEnvironment(P, 'production'), { defaultValue: undefined });

    await expect(firstValueFrom(api.listSdkKeys(P, 'production'))).rejects.toThrow(
      'The project "checkout-web" has no environment "production".',
    );
  });

  it('hands out copies, so callers cannot change its data', async () => {
    const [first] = await firstValueFrom(api.listFlags(P));
    first.name = 'changed';

    const [again] = await firstValueFrom(api.listFlags(P));
    expect(again?.name).toBe('New checkout flow');
  });

  it('creates a flag that is on only where asked', async () => {
    const flag = await firstValueFrom(
      api.createFlag(P, {
        key: 'dark-mode',
        name: ' Dark mode ',
        description: '',
        type: 'boolean',
        enabledIn: ['development'],
      }),
    );

    expect(flag.name).toBe('Dark mode');
    expect(flag.values).toEqual([false, true]);
    expect(flag.createdAt).toBe(new Date(NOW).toISOString());
    expect(flag.environments['development']?.enabled).toBe(true);
    expect(flag.environments['production']?.enabled).toBe(false);
    expect((await firstValueFrom(api.listFlags(P))).at(-1)?.key).toBe('dark-mode');
  });

  it('refuses a key that is taken or malformed', async () => {
    const body = { name: 'x', description: '', type: 'boolean' as const, enabledIn: [] };

    await expect(
      firstValueFrom(api.createFlag(P, { ...body, key: 'checkout-v2' })),
    ).rejects.toThrow('already has a flag with the key "checkout-v2"');
    await expect(firstValueFrom(api.createFlag(P, { ...body, key: 'Bad Key' }))).rejects.toThrow(
      'not a valid key',
    );
  });

  it('pulls and restores the kill switch in one environment only', async () => {
    const killed = await firstValueFrom(
      api.updateFlag(P, 'checkout-v2', { environment: 'production', killed: true }),
    );

    expect(killed.environments['production']?.killedAt).toBe(new Date(NOW).toISOString());
    expect(killed.environments['staging']?.killedAt).toBeNull();
    expect(killed.environments['production']?.strategy.kind).toBe('rollout');

    const restored = await firstValueFrom(
      api.updateFlag(P, 'checkout-v2', { environment: 'production', killed: false }),
    );
    expect(restored.environments['production']?.killedAt).toBeNull();
  });

  it('only lets variant flags change their values', async () => {
    await expect(
      firstValueFrom(
        api.updateFlag(P, 'checkout-v2', { environment: 'production', values: ['a'] }),
      ),
    ).rejects.toThrow('Only variant flags');

    const flag = await firstValueFrom(
      api.updateFlag(P, 'pricing-headline', { environment: 'production', values: ['a', 'b'] }),
    );
    expect(flag.values).toEqual(['a', 'b']);
  });

  it('refuses unknown flags and environments', async () => {
    await expect(
      firstValueFrom(api.updateFlag(P, 'nope', { environment: 'production' })),
    ).rejects.toThrow('no flag');
    await expect(
      firstValueFrom(api.updateFlag(P, 'checkout-v2', { environment: 'qa' })),
    ).rejects.toThrow('no environment');
  });

  it('starts a new environment with no flags unless it copies one', async () => {
    await firstValueFrom(
      api.createEnvironment(P, { key: 'qa', name: 'QA', production: false, copyFrom: null }),
    );
    await firstValueFrom(
      api.createEnvironment(P, { key: 'uat', name: 'UAT', production: false, copyFrom: 'staging' }),
    );

    const flags = await firstValueFrom(api.listFlags(P));
    expect(flags.some((flag) => 'qa' in flag.environments)).toBe(false);
    expect(flags.every((flag) => 'uat' in flag.environments)).toBe(true);
  });

  it('removes a flag from one environment, and deletes it with the last', async () => {
    await firstValueFrom(api.removeFlag(P, 'checkout-v2', 'staging'));
    await expect(firstValueFrom(api.removeFlag(P, 'checkout-v2', 'staging'))).rejects.toThrow(
      'The flag "checkout-v2" is not in the environment "staging".',
    );
    await expect(
      firstValueFrom(api.updateFlag(P, 'checkout-v2', { environment: 'staging' })),
    ).rejects.toThrow('not in the environment');

    await firstValueFrom(api.removeFlag(P, 'checkout-v2', 'development'));
    await firstValueFrom(api.removeFlag(P, 'checkout-v2', 'production'));

    const flags = await firstValueFrom(api.listFlags(P));
    expect(flags.map((flag) => flag.key)).not.toContain('checkout-v2');
  });

  describe('projects', () => {
    it('lists the example projects by name, with their counts', async () => {
      const projects = await firstValueFrom(api.listProjects());

      expect(projects.map((project) => project.key)).toEqual([
        'admin-console',
        'checkout-web',
        'mobile-app',
      ]);
      expect(projects[1]).toMatchObject({ name: 'Checkout Web', flagCount: 6, sdkKeyCount: 6 });
      expect(projects[0]?.environments.map((env) => env.key)).toEqual([
        'development',
        'production',
      ]);
    });

    it('creates a project with the default environments and nothing else', async () => {
      const created = await firstValueFrom(
        api.createProject({ key: 'payments-api', name: ' Payments API ' }),
      );

      expect(created).toMatchObject({
        key: 'payments-api',
        name: 'Payments API',
        createdAt: new Date(NOW).toISOString(),
        flagCount: 0,
        sdkKeyCount: 0,
      });
      expect(created.environments.map((env) => env.key)).toEqual([
        'development',
        'staging',
        'production',
      ]);
      expect(await firstValueFrom(api.listFlags('payments-api'))).toEqual([]);
    });

    it('refuses a project key that is taken or malformed', async () => {
      await expect(firstValueFrom(api.createProject({ key: P, name: 'Again' }))).rejects.toThrow(
        'already exists',
      );
      await expect(
        firstValueFrom(api.createProject({ key: 'Bad Key', name: 'Bad' })),
      ).rejects.toThrow('not a valid key');
    });

    it('renames a project and keeps its key', async () => {
      const renamed = await firstValueFrom(api.updateProject(P, { name: 'Storefront' }));

      expect(renamed).toMatchObject({ key: P, name: 'Storefront' });
    });

    it('deletes a project with everything in it', async () => {
      await firstValueFrom(api.deleteProject(P), { defaultValue: undefined });

      await expect(firstValueFrom(api.getProject(P))).rejects.toThrow(
        `There is no project "${P}".`,
      );
      await expect(firstValueFrom(api.listFlags(P))).rejects.toThrow('There is no project');
    });

    it("keeps each project's flags apart", async () => {
      await firstValueFrom(
        api.createFlag('mobile-app', {
          key: 'checkout-v2',
          name: 'Same key, other project',
          description: '',
          type: 'boolean',
          enabledIn: [],
        }),
      );

      const mobile = await firstValueFrom(api.listFlags('mobile-app'));
      expect(mobile.map((flag) => flag.name)).toEqual(['Same key, other project']);
      const web = await firstValueFrom(api.listFlags(P));
      expect(web.find((flag) => flag.key === 'checkout-v2')?.name).toBe('New checkout flow');
    });
  });
});
