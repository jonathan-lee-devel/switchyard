import { Injectable, InjectionToken, type Provider, inject } from '@angular/core';
import {
  type CreateEnvironmentDto,
  type CreateFlagDto,
  type CreateSdkKeyDto,
  ENVIRONMENT_KEY_PATTERN,
  type EnvironmentDto,
  FLAG_KEY_PATTERN,
  type FlagDto,
  type FlagEnvironmentStateDto,
  FlagType,
  type FlagValue,
  SDK_KEY_PREFIX,
  type SdkKeyDto,
  type UpdateFlagDto,
  onValue,
} from '@switchyard/common';
import { type Observable, map, timer } from 'rxjs';
import { CLOCK } from '../clock';
import { removeEnvironment } from './flag-serving';
import { FLAGS_API } from './flags-api';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './time';

/** How long the fake API takes to answer. Tests usually want 0. */
export const FAKE_API_LATENCY_MS = new InjectionToken<number>('Fake API latency', {
  providedIn: 'root',
  factory: () => 250,
});

const SEED_ENVIRONMENTS: readonly EnvironmentDto[] = [
  { key: 'development', name: 'Development', production: false },
  { key: 'staging', name: 'Staging', production: false },
  { key: 'production', name: 'Production', production: true },
];

const BOOLEAN_VALUES = [false, true];

/**
 * An in-memory stand-in for the flags API, seeded with the example flags and SDK keys
 * from the design. It applies the API's main rules (unique keys, known environments,
 * values only on variant flags, keys revoked only in their own environment, flags
 * deleted once in no environment) so tests can drive every screen without a server.
 */
@Injectable({ providedIn: 'root' })
export class FakeFlagsApi {
  private readonly now = inject(CLOCK);
  private readonly latency = inject(FAKE_API_LATENCY_MS);
  private environments: EnvironmentDto[] = [...SEED_ENVIRONMENTS];
  private flags: FlagDto[] = seedFlags(this.now());
  private sdkKeys: SdkKeyDto[] = seedSdkKeys(this.now());
  /** Makes each new key's id, in order, so tests can predict them. */
  private keysIssued = 0;

  listEnvironments(): Observable<EnvironmentDto[]> {
    return this.respond(() => this.environments);
  }

  createEnvironment(body: CreateEnvironmentDto): Observable<EnvironmentDto> {
    return this.respond(() => {
      if (!ENVIRONMENT_KEY_PATTERN.test(body.key)) {
        throw new Error(`"${body.key}" is not a valid key.`);
      }
      if (this.environments.some((env) => env.key === body.key)) {
        throw new Error(`An environment with the key "${body.key}" already exists.`);
      }
      const source = body.copyFrom;
      if (source !== null && !this.environments.some((env) => env.key === source)) {
        throw new Error(`There is no environment "${source}" to copy.`);
      }
      const environment: EnvironmentDto = {
        key: body.key,
        name: body.name.trim(),
        production: body.production,
      };
      this.environments = [...this.environments, environment];
      if (source !== null) {
        this.flags = this.flags.map((flag) => {
          const state = flag.environments[source];
          return state
            ? { ...flag, environments: { ...flag.environments, [body.key]: state } }
            : flag;
        });
      }
      return environment;
    });
  }

  deleteEnvironment(key: string): Observable<void> {
    return this.respond(() => {
      if (!this.environments.some((env) => env.key === key)) {
        throw new Error(`There is no environment "${key}".`);
      }
      this.environments = this.environments.filter((env) => env.key !== key);
      this.flags = removeEnvironment(this.flags, key);
      this.sdkKeys = this.sdkKeys.filter((sdkKey) => sdkKey.environment !== key);
    });
  }

  listFlags(): Observable<FlagDto[]> {
    return this.respond(() => this.flags);
  }

  createFlag(body: CreateFlagDto): Observable<FlagDto> {
    return this.respond(() => {
      if (!FLAG_KEY_PATTERN.test(body.key)) {
        throw new Error(`"${body.key}" is not a valid key.`);
      }
      if (this.flags.some((flag) => flag.key === body.key)) {
        throw new Error(`A flag with the key "${body.key}" already exists.`);
      }
      const values = body.type === FlagType.Boolean ? BOOLEAN_VALUES : (body.values ?? []);
      if (this.environments.length === 0) {
        throw new Error('Create an environment before adding flags.');
      }
      if (body.type === FlagType.Variants && values.length < 2) {
        throw new Error('A variant flag needs at least two values.');
      }
      const stamp = new Date(this.now()).toISOString();
      const flag: FlagDto = {
        key: body.key,
        name: body.name.trim(),
        description: body.description.trim(),
        type: body.type,
        values: [...values],
        createdAt: stamp,
        updatedAt: stamp,
        environments: Object.fromEntries(
          this.environments.map((env): [string, FlagEnvironmentStateDto] => [
            env.key,
            {
              enabled: body.enabledIn.includes(env.key),
              killedAt: null,
              strategy: { kind: 'everyone', serve: onValue({ values }) },
            },
          ]),
        ),
      };
      this.flags = [...this.flags, flag];
      return flag;
    });
  }

  updateFlag(key: string, body: UpdateFlagDto): Observable<FlagDto> {
    return this.respond(() => {
      const flag = this.flags.find((candidate) => candidate.key === key);
      if (!flag) {
        throw new Error(`There is no flag with the key "${key}".`);
      }
      const state = flag.environments[body.environment];
      if (!state) {
        throw this.notInEnvironment(key, body.environment);
      }
      if (body.values && flag.type !== FlagType.Variants) {
        throw new Error('Only variant flags have editable values.');
      }

      const now = new Date(this.now()).toISOString();
      const updated: FlagDto = {
        ...flag,
        values: body.values ? [...body.values] : flag.values,
        updatedAt: now,
        environments: {
          ...flag.environments,
          [body.environment]: {
            enabled: body.enabled ?? state.enabled,
            killedAt: body.killed === undefined ? state.killedAt : body.killed ? now : null,
            strategy: body.strategy ?? state.strategy,
          },
        },
      };
      this.flags = this.flags.map((candidate) => (candidate.key === key ? updated : candidate));
      return updated;
    });
  }

  removeFlag(key: string, environment: string): Observable<void> {
    return this.respond(() => {
      const flag = this.flags.find((candidate) => candidate.key === key);
      if (!flag) {
        throw new Error(`There is no flag with the key "${key}".`);
      }
      if (!flag.environments[environment]) {
        throw this.notInEnvironment(key, environment);
      }
      this.flags = removeEnvironment(this.flags, environment, key);
    });
  }

  listSdkKeys(environment: string): Observable<SdkKeyDto[]> {
    return this.respond(() => {
      this.requireEnvironment(environment);
      return this.sdkKeys.filter((sdkKey) => sdkKey.environment === environment);
    });
  }

  createSdkKey(environment: string, body: CreateSdkKeyDto): Observable<SdkKeyDto> {
    return this.respond(() => {
      this.requireEnvironment(environment);
      const name = body.name.trim();
      if (!name) {
        throw new Error('Give the key a name.');
      }
      this.keysIssued += 1;
      const id = `f${String(this.keysIssued).padStart(15, '0')}`;
      const sdkKey: SdkKeyDto = {
        id,
        project: FAKE_PROJECT,
        environment,
        name,
        key: fakeKey(id),
        createdAt: new Date(this.now()).toISOString(),
        lastUsedAt: null,
      };
      this.sdkKeys = [...this.sdkKeys, sdkKey];
      return sdkKey;
    });
  }

  revokeSdkKey(environment: string, id: string): Observable<void> {
    return this.respond(() => {
      const found = this.sdkKeys.some(
        (sdkKey) => sdkKey.id === id && sdkKey.environment === environment,
      );
      if (!found) {
        throw new Error(`The environment "${environment}" has no SDK key "${id}".`);
      }
      this.sdkKeys = this.sdkKeys.filter((sdkKey) => sdkKey.id !== id);
    });
  }

  private notInEnvironment(key: string, environment: string): Error {
    return this.environments.some((env) => env.key === environment)
      ? new Error(`The flag "${key}" is not in the environment "${environment}".`)
      : new Error(`There is no environment "${environment}".`);
  }

  private requireEnvironment(key: string): void {
    if (!this.environments.some((env) => env.key === key)) {
      throw new Error(`There is no environment "${key}".`);
    }
  }

  /** Runs `handler` after the latency, as a server would, and hands back a copy. */
  private respond<T>(handler: () => T): Observable<T> {
    return timer(this.latency).pipe(map(() => structuredClone(handler())));
  }
}

/** A seed flag's states: on for everyone in development and staging, `production` as given. */
function onOutsideProduction(
  production: FlagEnvironmentStateDto,
  serve: FlagValue = true,
): Record<string, FlagEnvironmentStateDto> {
  return {
    development: { enabled: true, killedAt: null, strategy: { kind: 'everyone', serve } },
    staging: { enabled: true, killedAt: null, strategy: { kind: 'everyone', serve } },
    production,
  };
}

/** A key in the API's format, `sysdk_<id>_<secret>`, with a secret made from the id. */
function fakeKey(id: string): string {
  return `${SDK_KEY_PREFIX}_${id}_${`Fk${id}`.padEnd(43, 'x')}`;
}

/** The one project the fake serves, until the admin manages projects. */
const FAKE_PROJECT = 'demo';

/** The example keys from the design: one in development, two in staging, three in production. */
function seedSdkKeys(now: number): SdkKeyDto[] {
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const sdkKey = (
    id: string,
    environment: string,
    name: string,
    createdAgoMs: number,
    usedAgoMs: number | null,
  ): SdkKeyDto => ({
    id,
    project: FAKE_PROJECT,
    environment,
    name,
    key: fakeKey(id),
    createdAt: at(-createdAgoMs),
    lastUsedAt: usedAgoMs === null ? null : at(-usedAgoMs),
  });

  return [
    sdkKey('58b23612f95a5d06', 'development', 'Local dev', 20 * DAY_MS, 12 * MINUTE_MS),
    sdkKey('3c9e1a7704bd2f58', 'staging', 'Web app', 18 * DAY_MS, 2 * MINUTE_MS),
    sdkKey('a41f0c6e92d7b315', 'staging', 'QA bot', 9 * DAY_MS, 5 * HOUR_MS),
    sdkKey('e7f0a15c3b6d9420', 'production', 'Old iOS build', 78 * DAY_MS, null),
    sdkKey('9c41e07ab2d3f815', 'production', 'Marketing site', 19 * DAY_MS, 3 * DAY_MS),
    sdkKey('0d5b8e2f6a1c9347', 'production', 'Web app', 5 * DAY_MS, 20_000),
  ];
}

/** Makes `FLAGS_API` the fake, answering after `latencyMs`. */
export function provideFakeFlagsApi(latencyMs = 0): Provider[] {
  return [
    { provide: FAKE_API_LATENCY_MS, useValue: latencyMs },
    { provide: FLAGS_API, useExisting: FakeFlagsApi },
  ];
}

/** The example flags from the design, timed relative to `now`. */
function seedFlags(now: number): FlagDto[] {
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const flag = (
    fields: Omit<FlagDto, 'type' | 'values' | 'createdAt'> & Partial<FlagDto>,
  ): FlagDto => ({
    type: FlagType.Boolean,
    values: BOOLEAN_VALUES,
    createdAt: at(-30 * DAY_MS),
    ...fields,
  });

  return [
    flag({
      key: 'checkout-v2',
      name: 'New checkout flow',
      description: 'The one-page checkout. Remove the old flow once this reaches 100%.',
      updatedAt: at(-2 * HOUR_MS),
      environments: onOutsideProduction({
        enabled: true,
        killedAt: null,
        strategy: {
          kind: 'rollout',
          serve: true,
          bucketBy: 'userId',
          paused: false,
          steps: [
            { percentage: 5, startsAt: at(-4 * DAY_MS) },
            { percentage: 25, startsAt: at(-2 * DAY_MS) },
            { percentage: 50, startsAt: at(2 * DAY_MS) },
            { percentage: 100, startsAt: at(4 * DAY_MS) },
          ],
        },
      }),
    }),
    flag({
      key: 'pricing-headline',
      name: 'Pricing page headline',
      description: 'Which headline converts best on /pricing.',
      type: FlagType.Variants,
      values: [
        'Feature flags for Angular',
        'Ship features, not redeploys',
        'Flags that stream to your app',
      ],
      updatedAt: at(-DAY_MS),
      environments: onOutsideProduction(
        {
          enabled: true,
          killedAt: null,
          strategy: {
            kind: 'ab-test',
            bucketBy: 'userId',
            startedAt: at(-DAY_MS),
            variants: [
              { value: 'Feature flags for Angular', weight: 34 },
              { value: 'Ship features, not redeploys', weight: 33 },
              { value: 'Flags that stream to your app', weight: 33 },
            ],
          },
        },
        'Feature flags for Angular',
      ),
    }),
    flag({
      key: 'bulk-edit',
      name: 'Bulk flag editor',
      description: 'Edit many flags at once. Enterprise and Acme staff only for now.',
      updatedAt: at(-3 * DAY_MS),
      environments: onOutsideProduction({
        enabled: true,
        killedAt: null,
        strategy: {
          kind: 'targeting',
          fallthrough: false,
          rules: [
            {
              attribute: 'plan',
              operator: 'is-one-of',
              values: ['enterprise', 'business'],
              serve: true,
            },
            { attribute: 'email', operator: 'ends-with', values: ['@acme.io'], serve: true },
          ],
        },
      }),
    }),
    flag({
      key: 'search-backend-v2',
      name: 'Search backend v2',
      description: 'Routes search to the new index.',
      updatedAt: at(-14 * DAY_MS),
      environments: onOutsideProduction({
        enabled: true,
        killedAt: null,
        strategy: { kind: 'everyone', serve: true },
      }),
    }),
    flag({
      key: 'recs-widget',
      name: 'Recommendations widget',
      description: 'Product recommendations on the cart page.',
      updatedAt: at(-14 * MINUTE_MS),
      environments: onOutsideProduction({
        enabled: true,
        killedAt: at(-14 * MINUTE_MS),
        strategy: { kind: 'everyone', serve: true },
      }),
    }),
    flag({
      key: 'onboarding-tour',
      name: 'Onboarding tour',
      description: 'Guided tour for first-time admins.',
      createdAt: at(-5 * MINUTE_MS),
      updatedAt: at(-5 * MINUTE_MS),
      environments: onOutsideProduction({
        enabled: false,
        killedAt: null,
        strategy: { kind: 'everyone', serve: true },
      }),
    }),
  ];
}
