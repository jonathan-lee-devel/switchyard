import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CLOCK } from '../clock';
import { provideFakeFlagsApi } from '../flags/fake-flags-api';
import { FlagsStore } from '../flags/flags-store';
import { SdkKeysStore } from './sdk-keys-store';

const NOW = Date.parse('2026-12-19T12:00:00Z');

const settle = () => TestBed.inject(ApplicationRef).whenStable();

describe('SdkKeysStore', () => {
  let flags: FlagsStore;
  let keys: SdkKeysStore;

  const names = (environment: string) => keys.keysIn(environment).map((key) => key.name);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: CLOCK, useValue: () => NOW }, provideFakeFlagsApi()],
    });
    flags = TestBed.inject(FlagsStore);
    keys = TestBed.inject(SdkKeysStore);
    await settle();
  });

  it("loads every environment's keys once the environments have", () => {
    expect(keys.status()).toBe('ready');
    expect(names('development')).toEqual(['Local dev']);
    expect(names('production')).toEqual(['Old iOS build', 'Marketing site', 'Web app']);
  });

  it('adds a created key to its environment', async () => {
    const created = await keys.create('staging', { name: 'Checkout widget' });

    expect(created.environment).toBe('staging');
    expect(names('staging')).toEqual(['Web app', 'QA bot', 'Checkout widget']);
  });

  it('drops a revoked key', async () => {
    const [oldest] = keys.keysIn('production');
    await keys.revoke(oldest);

    expect(names('production')).toEqual(['Marketing site', 'Web app']);
  });

  it('loads an environment added later, which has no keys', async () => {
    await flags.createEnvironment({ key: 'qa', name: 'QA', production: false, copyFrom: null });
    await settle();

    expect(keys.status()).toBe('ready');
    expect(keys.byEnvironment()).toHaveProperty('qa', []);
    expect(names('production')).toHaveLength(3);
  });
});
