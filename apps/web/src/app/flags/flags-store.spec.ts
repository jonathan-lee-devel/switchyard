import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { FlagDto } from '@jdevel/switchyard-common';
import { of, throwError } from 'rxjs';
import { provideFakeFlagsApi } from './fake-flags-api';
import { FLAGS_API, type FlagsApi } from './flags-api';
import { FlagsStore, describeError } from './flags-store';
import { CurrentProject, INITIAL_PROJECT } from '../projects/current-project';

const settle = () => TestBed.inject(ApplicationRef).whenStable();

describe('FlagsStore', () => {
  describe('with the fake API', () => {
    let store: FlagsStore;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideFakeFlagsApi()],
      });
      store = TestBed.inject(FlagsStore);
    });

    it('loads environments and flags', async () => {
      expect(store.status()).toBe('loading');

      await settle();

      expect(store.status()).toBe('ready');
      expect(store.environments()).toHaveLength(3);
      expect(store.flags().length).toBeGreaterThan(0);
    });

    it('adds a created flag to the list', async () => {
      await settle();

      await store.create({
        key: 'dark-mode',
        name: 'Dark mode',
        description: '',
        type: 'boolean',
        enabledIn: [],
      });

      expect(store.flags().at(-1)?.key).toBe('dark-mode');
    });

    it('replaces an updated flag in place', async () => {
      await settle();
      const index = store.flags().findIndex((flag) => flag.key === 'onboarding-tour');

      await store.update('onboarding-tour', { environment: 'production', enabled: true });

      expect(store.flags()[index]?.environments['production']?.enabled).toBe(true);
    });

    it('takes a removed flag out of one environment, and drops it with the last', async () => {
      await settle();
      const environmentsOf = () =>
        Object.keys(store.flags().find((flag) => flag.key === 'bulk-edit')?.environments ?? {});

      await store.removeFlag('bulk-edit', 'production');
      expect(environmentsOf()).toEqual(['development', 'staging']);

      await store.removeFlag('bulk-edit', 'development');
      await store.removeFlag('bulk-edit', 'staging');
      expect(store.flags().map((flag) => flag.key)).not.toContain('bulk-edit');
    });

    it('adds a created environment with no flags unless it copies one', async () => {
      await settle();

      await store.createEnvironment({ key: 'qa', name: 'QA', production: false, copyFrom: null });
      await settle();

      expect(store.flags().some((flag) => 'qa' in flag.environments)).toBe(false);
    });

    it('adds a created environment, and reloads flags with their state in it', async () => {
      await settle();

      await store.createEnvironment({
        key: 'qa',
        name: 'QA',
        production: false,
        copyFrom: 'staging',
      });
      await settle();

      expect(store.environments().at(-1)).toEqual({ key: 'qa', name: 'QA', production: false });
      const flag = store.flags().find((candidate) => candidate.key === 'checkout-v2');
      expect(flag?.environments['qa']).toEqual(flag?.environments['staging']);
    });

    it("drops a deleted environment, and each flag's state in it", async () => {
      await settle();

      await store.deleteEnvironment('staging');

      expect(store.environments().map((env) => env.key)).toEqual(['development', 'production']);
      expect(store.flags().every((flag) => !('staging' in flag.environments))).toBe(true);
    });

    it('drops the flags that were only in a deleted environment', async () => {
      await settle();
      await store.removeFlag('bulk-edit', 'development');
      await store.removeFlag('bulk-edit', 'production');

      await store.deleteEnvironment('staging');

      expect(store.flags().map((flag) => flag.key)).not.toContain('bulk-edit');
    });
  });

  it('reports an error when the list cannot load', async () => {
    const failing: Partial<FlagsApi> = {
      listEnvironments: () => of([]),
      listFlags: () => throwError(() => new Error('down')),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: FLAGS_API, useValue: failing },
        { provide: INITIAL_PROJECT, useValue: 'web' },
      ],
    });
    const store = TestBed.inject(FlagsStore);

    await settle();

    expect(store.status()).toBe('error');
    expect(store.loadError()).toBe('down');
    expect(store.flags()).toEqual([] satisfies FlagDto[]);
  });
});

describe('FlagsStore across projects', () => {
  it('loads nothing until a project is open, then loads that project', async () => {
    TestBed.configureTestingModule({ providers: [provideFakeFlagsApi(0, { project: null })] });
    const store = TestBed.inject(FlagsStore);

    await settle();
    expect(store.status()).toBe('loading');
    await expect(
      store.create({ key: 'x', name: 'x', description: '', type: 'boolean', enabledIn: [] }),
    ).rejects.toThrow('Open a project first.');

    TestBed.inject(CurrentProject).open('admin-console');
    await settle();

    expect(store.status()).toBe('ready');
    expect(store.environments().map((env) => env.key)).toEqual(['development', 'production']);
    expect(store.flags()).toEqual([]);
  });

  it("swaps in another project's flags when it opens", async () => {
    TestBed.configureTestingModule({ providers: [provideFakeFlagsApi()] });
    const store = TestBed.inject(FlagsStore);
    await settle();
    expect(store.flags().length).toBeGreaterThan(0);

    TestBed.inject(CurrentProject).open('mobile-app');
    await settle();

    expect(store.flags()).toEqual([]);
  });
});

describe('describeError', () => {
  it('uses the error message, with a fallback', () => {
    expect(describeError(new Error('Key taken'))).toBe('Key taken');
    expect(describeError('nope')).toBe('Something went wrong. Try again.');
  });
});
