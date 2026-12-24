import { Injectable, InjectionToken, type Provider, inject } from '@angular/core';
import {
  DEFAULT_ENVIRONMENTS as COMMON_DEFAULT_ENVIRONMENTS,
  type CreateEnvironmentDto,
  type CreateFlagDto,
  type CreateProjectDto,
  type CreateSdkKeyDto,
  type CreateUserAttributeDto,
  DEFAULT_USER_ATTRIBUTES,
  ENVIRONMENT_KEY_PATTERN,
  type EnvironmentDto,
  FLAG_KEY_PATTERN,
  type FlagDto,
  type FlagEnvironmentStateDto,
  FlagType,
  type FlagValue,
  PROJECT_KEY_PATTERN,
  type ProjectDto,
  SDK_KEY_PREFIX,
  type SdkKeyDto,
  type UpdateFlagDto,
  type UpdateProjectDto,
  type UpdateUserAttributeDto,
  type UserAttributeDto,
  changeStrategy,
  onValue,
  pauseProblem,
  strategyAttributes,
} from '@jdevel/switchyard-common';
import { type Observable, map, timer } from 'rxjs';
import { CLOCK } from '../clock';
import { removeEnvironment } from './flag-serving';
import { INITIAL_PROJECT, PROJECT_MEMORY } from '../projects/current-project';
import { FLAGS_API, type FlagsApi } from './flags-api';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './time';

/** How long the fake API takes to answer. Tests usually want 0. */
export const FAKE_API_LATENCY_MS = new InjectionToken<number>('Fake API latency', {
  providedIn: 'root',
  factory: () => 250,
});

const DEFAULT_ENVIRONMENTS: readonly EnvironmentDto[] = COMMON_DEFAULT_ENVIRONMENTS.map((env) =>
  structuredClone(env),
);

const BOOLEAN_VALUES = [false, true];

/** The project the fake's example flags and SDK keys are in, and tests open by default. */
export const FAKE_PROJECT = 'checkout-web';

/** One project's data. */
interface FakeProject {
  key: string;
  name: string;
  createdAt: string;
  environments: EnvironmentDto[];
  flags: FlagDto[];
  userAttributes: UserAttributeDto[];
  sdkKeys: SdkKeyDto[];
}

/**
 * An in-memory stand-in for the admin API, seeded with the example projects, flags and
 * SDK keys from the design. It applies the API's main rules (unique keys, known projects
 * and environments, values only on variant flags, strategies only on listed user attributes,
 * keys revoked only in their own environment, flags deleted once in no environment) so tests
 * can drive every screen without a server.
 */
@Injectable({ providedIn: 'root' })
export class FakeFlagsApi implements FlagsApi {
  private readonly now = inject(CLOCK);
  private readonly latency = inject(FAKE_API_LATENCY_MS);
  private projects: FakeProject[] = seedProjects(this.now());
  /** Makes each new key's id, in order, so tests can predict them. */
  private keysIssued = 0;

  listProjects(): Observable<ProjectDto[]> {
    return this.respond(() =>
      [...this.projects]
        .toSorted(
          (a, b) =>
            a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.key.localeCompare(b.key),
        )
        .map(toProjectDto),
    );
  }

  getProject(project: string): Observable<ProjectDto> {
    return this.respond(() => toProjectDto(this.project(project)));
  }

  createProject(body: CreateProjectDto): Observable<ProjectDto> {
    return this.respond(() => {
      if (!PROJECT_KEY_PATTERN.test(body.key)) {
        throw new Error(`"${body.key}" is not a valid key.`);
      }
      if (this.projects.some((candidate) => candidate.key === body.key)) {
        throw new Error(`A project with the key "${body.key}" already exists.`);
      }
      const created: FakeProject = {
        key: body.key,
        name: body.name.trim(),
        createdAt: new Date(this.now()).toISOString(),
        environments: DEFAULT_ENVIRONMENTS.map((env) => ({ ...env })),
        flags: [],
        userAttributes: DEFAULT_USER_ATTRIBUTES.map((attr) => structuredClone(attr)),
        sdkKeys: [],
      };
      this.projects = [...this.projects, created];
      return toProjectDto(created);
    });
  }

  updateProject(project: string, body: UpdateProjectDto): Observable<ProjectDto> {
    return this.respond(() => {
      const found = this.project(project);
      found.name = body.name.trim();
      return toProjectDto(found);
    });
  }

  deleteProject(project: string): Observable<void> {
    return this.respond(() => {
      this.project(project);
      this.projects = this.projects.filter((candidate) => candidate.key !== project);
    });
  }

  listEnvironments(project: string): Observable<EnvironmentDto[]> {
    return this.respond(() => this.project(project).environments);
  }

  createEnvironment(project: string, body: CreateEnvironmentDto): Observable<EnvironmentDto> {
    return this.respond(() => {
      const data = this.project(project);
      if (!ENVIRONMENT_KEY_PATTERN.test(body.key)) {
        throw new Error(`"${body.key}" is not a valid key.`);
      }
      if (data.environments.some((env) => env.key === body.key)) {
        throw new Error(`The project already has an environment with the key "${body.key}".`);
      }
      const source = body.copyFrom;
      if (source !== null && !data.environments.some((env) => env.key === source)) {
        throw new Error(`There is no environment "${source}" to copy.`);
      }
      const environment: EnvironmentDto = {
        key: body.key,
        name: body.name.trim(),
        production: body.production,
      };
      data.environments = [...data.environments, environment];
      if (source !== null) {
        // The fake's data is its own (it answers with copies), so it changes in place.
        for (const flag of data.flags) {
          const state = flag.environments[source];
          if (state) {
            flag.environments[body.key] = state;
          }
        }
      }
      return environment;
    });
  }

  deleteEnvironment(project: string, key: string): Observable<void> {
    return this.respond(() => {
      const data = this.project(project);
      this.requireEnvironment(data, key);
      data.environments = data.environments.filter((env) => env.key !== key);
      data.flags = removeEnvironment(data.flags, key);
      data.sdkKeys = data.sdkKeys.filter((sdkKey) => sdkKey.environment !== key);
    });
  }

  listFlags(project: string): Observable<FlagDto[]> {
    return this.respond(() => this.project(project).flags);
  }

  createFlag(project: string, body: CreateFlagDto): Observable<FlagDto> {
    return this.respond(() => {
      const data = this.project(project);
      if (!FLAG_KEY_PATTERN.test(body.key)) {
        throw new Error(`"${body.key}" is not a valid key.`);
      }
      if (data.flags.some((flag) => flag.key === body.key)) {
        throw new Error(`The project already has a flag with the key "${body.key}".`);
      }
      const values = body.type === FlagType.Boolean ? BOOLEAN_VALUES : (body.values ?? []);
      if (data.environments.length === 0) {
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
          data.environments.map((env): [string, FlagEnvironmentStateDto] => [
            env.key,
            {
              enabled: body.enabledIn.includes(env.key),
              killedAt: null,
              strategy: { kind: 'everyone', serve: onValue({ values }) },
            },
          ]),
        ),
      };
      data.flags = [...data.flags, flag];
      return flag;
    });
  }

  updateFlag(project: string, key: string, body: UpdateFlagDto): Observable<FlagDto> {
    return this.respond(() => {
      const data = this.project(project);
      const flag = this.flag(data, key);
      const state = flag.environments[body.environment];
      if (!state) {
        throw this.notInEnvironment(data, key, body.environment);
      }
      if (body.values && flag.type !== FlagType.Variants) {
        throw new Error('Only variant flags have editable values.');
      }
      const pausing = pauseProblem(state.strategy, body);
      if (pausing) {
        throw new Error(pausing);
      }
      const unlisted = (body.strategy ? strategyAttributes(body.strategy) : []).find(
        (name) => !data.userAttributes.some((attr) => attr.name === name),
      );
      if (unlisted !== undefined) {
        throw new Error(
          `The project has no user attribute "${unlisted}". Add it under User attributes first.`,
        );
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
            strategy: changeStrategy(state.strategy, body, now),
          },
        },
      };
      data.flags = data.flags.map((candidate) => (candidate.key === key ? updated : candidate));
      return updated;
    });
  }

  removeFlag(project: string, key: string, environment: string): Observable<void> {
    return this.respond(() => {
      const data = this.project(project);
      const flag = this.flag(data, key);
      if (!flag.environments[environment]) {
        throw this.notInEnvironment(data, key, environment);
      }
      data.flags = removeEnvironment(data.flags, environment, key);
    });
  }

  listUserAttributes(project: string): Observable<UserAttributeDto[]> {
    return this.respond(() => this.project(project).userAttributes);
  }

  createUserAttribute(project: string, body: CreateUserAttributeDto): Observable<UserAttributeDto> {
    return this.respond(() => {
      const data = this.project(project);
      if (data.userAttributes.some((attr) => attr.name === body.name)) {
        throw new Error(`The project already has a user attribute "${body.name}".`);
      }
      const created: UserAttributeDto = { ...body };
      data.userAttributes = [...data.userAttributes, created];
      return created;
    });
  }

  updateUserAttribute(
    project: string,
    name: string,
    body: UpdateUserAttributeDto,
  ): Observable<UserAttributeDto> {
    return this.respond(() => {
      const data = this.project(project);
      this.requireUserAttribute(data, name);
      const updated: UserAttributeDto = { name, ...body };
      data.userAttributes = data.userAttributes.map((attr) =>
        attr.name === name ? updated : attr,
      );
      return updated;
    });
  }

  deleteUserAttribute(project: string, name: string): Observable<void> {
    return this.respond(() => {
      const data = this.project(project);
      this.requireUserAttribute(data, name);
      const users = data.flags.filter((flag) =>
        Object.values(flag.environments).some((state) =>
          strategyAttributes(state.strategy).includes(name),
        ),
      );
      if (users.length > 0) {
        throw new Error(
          `Flags still use "${name}": ${users.map((flag) => flag.key).join(', ')}. Take it out of them first.`,
        );
      }
      data.userAttributes = data.userAttributes.filter((attr) => attr.name !== name);
    });
  }

  listSdkKeys(project: string, environment: string): Observable<SdkKeyDto[]> {
    return this.respond(() => {
      const data = this.project(project);
      this.requireEnvironment(data, environment);
      return data.sdkKeys.filter((sdkKey) => sdkKey.environment === environment);
    });
  }

  createSdkKey(project: string, environment: string, body: CreateSdkKeyDto): Observable<SdkKeyDto> {
    return this.respond(() => {
      const data = this.project(project);
      this.requireEnvironment(data, environment);
      const name = body.name.trim();
      if (!name) {
        throw new Error('Give the key a name.');
      }
      this.keysIssued += 1;
      const id = `f${String(this.keysIssued).padStart(15, '0')}`;
      const sdkKey: SdkKeyDto = {
        id,
        project,
        environment,
        name,
        key: fakeKey(id),
        createdAt: new Date(this.now()).toISOString(),
        lastUsedAt: null,
      };
      data.sdkKeys = [...data.sdkKeys, sdkKey];
      return sdkKey;
    });
  }

  revokeSdkKey(project: string, environment: string, id: string): Observable<void> {
    return this.respond(() => {
      const data = this.project(project);
      const found = data.sdkKeys.some(
        (sdkKey) => sdkKey.id === id && sdkKey.environment === environment,
      );
      if (!found) {
        throw new Error(`The environment "${environment}" has no SDK key "${id}".`);
      }
      data.sdkKeys = data.sdkKeys.filter((sdkKey) => sdkKey.id !== id);
    });
  }

  private project(key: string): FakeProject {
    const found = this.projects.find((candidate) => candidate.key === key);
    if (!found) {
      throw new Error(`There is no project "${key}".`);
    }
    return found;
  }

  private flag(data: FakeProject, key: string): FlagDto {
    const found = data.flags.find((candidate) => candidate.key === key);
    if (!found) {
      throw new Error(`There is no flag with the key "${key}".`);
    }
    return found;
  }

  private notInEnvironment(data: FakeProject, key: string, environment: string): Error {
    return data.environments.some((env) => env.key === environment)
      ? new Error(`The flag "${key}" is not in the environment "${environment}".`)
      : new Error(`There is no environment "${environment}".`);
  }

  private requireEnvironment(data: FakeProject, key: string): void {
    if (!data.environments.some((env) => env.key === key)) {
      throw new Error(`The project "${data.key}" has no environment "${key}".`);
    }
  }

  private requireUserAttribute(data: FakeProject, name: string): void {
    if (!data.userAttributes.some((attr) => attr.name === name)) {
      throw new Error(`The project has no user attribute "${name}".`);
    }
  }

  /** Runs `handler` after the latency, as a server would, and hands back a copy. */
  private respond<T>(handler: () => T): Observable<T> {
    return timer(this.latency).pipe(map(() => structuredClone(handler())));
  }
}

function toProjectDto(data: FakeProject): ProjectDto {
  return {
    key: data.key,
    name: data.name,
    createdAt: data.createdAt,
    environments: data.environments,
    flagCount: data.flags.length,
    sdkKeyCount: data.sdkKeys.length,
  };
}

/**
 * The example projects: Checkout Web holds the example flags and SDK keys; the others
 * are as new projects start, one of them without staging.
 */
function seedProjects(now: number): FakeProject[] {
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const empty = (key: string, name: string, createdAgoMs: number, envs = DEFAULT_ENVIRONMENTS) => ({
    key,
    name,
    createdAt: at(-createdAgoMs),
    environments: envs.map((env) => ({ ...env })),
    flags: [],
    userAttributes: DEFAULT_USER_ATTRIBUTES.map((attr) => structuredClone(attr)),
    sdkKeys: [],
  });
  return [
    {
      key: FAKE_PROJECT,
      name: 'Checkout Web',
      createdAt: at(-30 * DAY_MS),
      environments: DEFAULT_ENVIRONMENTS.map((env) => ({ ...env })),
      flags: seedFlags(now),
      userAttributes: seedUserAttributes(),
      sdkKeys: seedSdkKeys(now),
    },
    empty(
      'admin-console',
      'Admin Console',
      60 * DAY_MS,
      DEFAULT_ENVIRONMENTS.filter((env) => env.key !== 'staging'),
    ),
    empty('mobile-app', 'Mobile App', 2 * DAY_MS),
  ];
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

/**
 * Makes `FLAGS_API` the fake, answering after `latencyMs`, with `project` open: the
 * example project by default, or none for `null`.
 */
export function provideFakeFlagsApi(
  latencyMs = 0,
  { project = FAKE_PROJECT }: { project?: string | null } = {},
): Provider[] {
  return [
    { provide: FAKE_API_LATENCY_MS, useValue: latencyMs },
    { provide: FLAGS_API, useExisting: FakeFlagsApi },
    { provide: INITIAL_PROJECT, useValue: project },
    // Tests start from nothing remembered; provide PROJECT_MEMORY after this to change that.
    { provide: PROJECT_MEMORY, useValue: null },
  ];
}

/** Makes `FLAGS_API` the fake with some endpoints replaced. Put it after `provideFakeFlagsApi()`. */
export function fakeFlagsApiWith(overrides: Partial<FlagsApi>): Provider {
  return {
    provide: FLAGS_API,
    useFactory: (): FlagsApi => {
      const fake = inject(FakeFlagsApi);
      return {
        listProjects: () => fake.listProjects(),
        getProject: (project) => fake.getProject(project),
        createProject: (body) => fake.createProject(body),
        updateProject: (project, body) => fake.updateProject(project, body),
        deleteProject: (project) => fake.deleteProject(project),
        listEnvironments: (project) => fake.listEnvironments(project),
        createEnvironment: (project, body) => fake.createEnvironment(project, body),
        deleteEnvironment: (project, key) => fake.deleteEnvironment(project, key),
        listFlags: (project) => fake.listFlags(project),
        createFlag: (project, body) => fake.createFlag(project, body),
        updateFlag: (project, key, body) => fake.updateFlag(project, key, body),
        removeFlag: (project, key, environment) => fake.removeFlag(project, key, environment),
        listUserAttributes: (project) => fake.listUserAttributes(project),
        createUserAttribute: (project, body) => fake.createUserAttribute(project, body),
        updateUserAttribute: (project, name, body) => fake.updateUserAttribute(project, name, body),
        deleteUserAttribute: (project, name) => fake.deleteUserAttribute(project, name),
        listSdkKeys: (project, environment) => fake.listSdkKeys(project, environment),
        createSdkKey: (project, environment, body) => fake.createSdkKey(project, environment, body),
        revokeSdkKey: (project, environment, id) => fake.revokeSdkKey(project, environment, id),
        ...overrides,
      };
    },
  };
}

/** The example user attributes from the design. Flags use the first three. */
function seedUserAttributes(): UserAttributeDto[] {
  return [
    { name: 'userId', description: 'Stable ID, from the sub claim', values: [] },
    { name: 'email', description: 'Profile email, in lowercase', values: [] },
    {
      name: 'plan',
      description: 'Billing plan, from the plan claim',
      values: ['free', 'pro', 'business', 'enterprise'],
    },
    { name: 'country', description: 'Two-letter code from the profile', values: [] },
    {
      name: 'betaTester',
      description: 'Opted in from account settings',
      values: ['true', 'false'],
    },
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
          pausedAt: null,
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
