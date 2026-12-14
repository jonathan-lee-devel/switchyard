import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CLOCK } from '../clock';
import { FAKE_API_LATENCY_MS, FakeFlagsApi } from './fake-flags-api';

const NOW = Date.parse('2026-12-14T12:00:00Z');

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
    const environments = await firstValueFrom(api.listEnvironments());
    const flags = await firstValueFrom(api.listFlags());

    expect(environments.map((env) => env.key)).toEqual(['development', 'staging', 'production']);
    expect(flags.map((flag) => flag.key)).toContain('checkout-v2');
    expect(Object.keys(flags[0]?.environments ?? {})).toEqual([
      'development',
      'staging',
      'production',
    ]);
  });

  it('hands out copies, so callers cannot change its data', async () => {
    const [first] = await firstValueFrom(api.listFlags());
    first.name = 'changed';

    const [again] = await firstValueFrom(api.listFlags());
    expect(again?.name).toBe('New checkout flow');
  });

  it('creates a flag that is on only where asked', async () => {
    const flag = await firstValueFrom(
      api.createFlag({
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
    expect((await firstValueFrom(api.listFlags())).at(-1)?.key).toBe('dark-mode');
  });

  it('refuses a key that is taken or malformed', async () => {
    const body = { name: 'x', description: '', type: 'boolean' as const, enabledIn: [] };

    await expect(firstValueFrom(api.createFlag({ ...body, key: 'checkout-v2' }))).rejects.toThrow(
      'already exists',
    );
    await expect(firstValueFrom(api.createFlag({ ...body, key: 'Bad Key' }))).rejects.toThrow(
      'not a valid key',
    );
  });

  it('pulls and restores the kill switch in one environment only', async () => {
    const killed = await firstValueFrom(
      api.updateFlag('checkout-v2', { environment: 'production', killed: true }),
    );

    expect(killed.environments['production']?.killedAt).toBe(new Date(NOW).toISOString());
    expect(killed.environments['staging']?.killedAt).toBeNull();
    expect(killed.environments['production']?.strategy.kind).toBe('rollout');

    const restored = await firstValueFrom(
      api.updateFlag('checkout-v2', { environment: 'production', killed: false }),
    );
    expect(restored.environments['production']?.killedAt).toBeNull();
  });

  it('only lets variant flags change their values', async () => {
    await expect(
      firstValueFrom(api.updateFlag('checkout-v2', { environment: 'production', values: ['a'] })),
    ).rejects.toThrow('Only variant flags');

    const flag = await firstValueFrom(
      api.updateFlag('pricing-headline', { environment: 'production', values: ['a', 'b'] }),
    );
    expect(flag.values).toEqual(['a', 'b']);
  });

  it('refuses unknown flags and environments', async () => {
    await expect(
      firstValueFrom(api.updateFlag('nope', { environment: 'production' })),
    ).rejects.toThrow('no flag');
    await expect(
      firstValueFrom(api.updateFlag('checkout-v2', { environment: 'qa' })),
    ).rejects.toThrow('no environment');
  });
});
