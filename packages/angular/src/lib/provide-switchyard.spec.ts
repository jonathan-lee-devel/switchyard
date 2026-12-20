import { TestBed } from '@angular/core/testing';
import { SWITCHYARD_CONFIG } from './config';
import { provideSwitchyard } from './provide-switchyard';

const SDK_KEY = `sysdk_0123456789abcdef_${'k'.repeat(43)}`;

describe('provideSwitchyard', () => {
  it('registers the config for the SDK to read', () => {
    TestBed.configureTestingModule({
      providers: [provideSwitchyard({ sdkKey: SDK_KEY, baseUrl: 'https://flags.example.com' })],
    });

    expect(TestBed.inject(SWITCHYARD_CONFIG)).toEqual({
      sdkKey: SDK_KEY,
      baseUrl: 'https://flags.example.com',
    });
  });

  it.each([
    ['an empty key', ''],
    ['an admin secret', 'hunter2'],
    ['a key with its secret cut off', SDK_KEY.slice(0, -1)],
  ])('refuses %s, naming what it needs', (_case, sdkKey) => {
    expect(() => provideSwitchyard({ sdkKey })).toThrow(
      'provideSwitchyard() needs an SDK key, which starts with "sysdk_".',
    );
  });
});
