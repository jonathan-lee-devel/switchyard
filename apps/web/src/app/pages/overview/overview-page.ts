import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEFAULT_USER_ATTRIBUTES } from '@jdevel/switchyard-common';
import { FlagsStore } from '../../flags/flags-store';
import { InstanceHealthService, healthTone } from '../../health/instance-health';
import { projectPageUrl } from '../../navigation';
import { CurrentProject } from '../../projects/current-project';
import { ProjectsStore } from '../../projects/projects-store';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { Icon } from '../../ui/icon';
import { PageHeader } from '../../ui/page-header';
import { UserAttributesStore } from '../../user-attributes/user-attributes-store';

interface Readout {
  readonly label: string;
  readonly value: string;
  readonly tone?: 'go' | 'caution' | 'stop';
  /** Show a status light before the value. */
  readonly dot?: boolean;
  /** Read out instead of the value, when the value alone says nothing to a screen reader. */
  readonly spoken?: string;
}

export interface SetupStep {
  readonly title: string;
  readonly description: string;
  readonly done: boolean;
  readonly action: string;
  /** The project page the action opens. */
  readonly path: string;
}

/** How many user attributes the setup step names before it only counts them. */
const ATTRIBUTES_NAMED = 4;

/** `a`, `a and b`, `a, b and c`. */
export function listPhrase(items: readonly string[]): string {
  if (items.length <= 1) {
    return items[0] ?? '';
  }
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * The open project at a glance: whether the API is up, how many SDK keys, flags and
 * environments it has, and the steps that take it from new to serving an Angular app,
 * each ticked off once done.
 */
@Component({
  selector: 'app-overview-page',
  imports: [Icon, PageHeader, RouterLink],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
  host: { class: 'page page--spaced' },
})
export class OverviewPage {
  private readonly health = inject(InstanceHealthService).state;
  private readonly flagsStore = inject(FlagsStore);
  private readonly keysStore = inject(SdkKeysStore);
  private readonly attributesStore = inject(UserAttributesStore);
  private readonly projects = inject(ProjectsStore);
  private readonly projectKey = inject(CurrentProject).key;

  /** The project's name, or its key until the list of projects loads. */
  protected readonly name = computed(
    () => this.projects.current()?.name ?? this.projectKey() ?? 'this project',
  );

  protected readonly description = computed(
    () =>
      `How ${this.name()} is set up. Its flags, environments and SDK keys belong to this project alone, and stream to its apps over SSE.`,
  );

  private readonly keyCount = computed(() =>
    Object.values(this.keysStore.byEnvironment()).reduce((sum, keys) => sum + keys.length, 0),
  );

  protected readonly readouts = computed((): readonly Readout[] => {
    const health = this.health();
    const api: Readout =
      health.kind === 'loading'
        ? { label: 'API', value: '…', spoken: 'Checking' }
        : health.kind === 'unreachable'
          ? { label: 'API', value: 'Down', tone: 'stop', dot: true, spoken: 'Unreachable' }
          : {
              label: 'API',
              value: health.status,
              dot: true,
              tone: healthTone(health),
            };
    const loading = { value: '…', spoken: 'Loading' };
    const count = (ready: boolean, value: number) => (ready ? { value: String(value) } : loading);
    const flagsReady = this.flagsStore.status() === 'ready';

    return [
      api,
      { label: 'SDK keys', ...count(this.keysStore.status() === 'ready', this.keyCount()) },
      { label: 'Flags', ...count(flagsReady, this.flagsStore.flags().length) },
      { label: 'Environments', ...count(flagsReady, this.flagsStore.environments().length) },
    ];
  });

  protected readonly steps = computed((): readonly SetupStep[] => {
    const project = this.projectKey() ?? '';
    const environments = this.flagsStore.environments().map((env) => env.key);
    const hasEnvironments = environments.length > 0;
    return [
      hasEnvironments
        ? {
            title: 'Environments are ready',
            description: `${listPhrase(environments)} ${environments.length === 1 ? 'is' : 'are'} set up. Add or remove environments any time.`,
            done: true,
            action: 'Environments',
            path: projectPageUrl(project, 'environments'),
          }
        : {
            title: 'Create an environment',
            description: 'Development, staging, production: each keeps its own flag states.',
            done: false,
            action: 'New environment',
            path: projectPageUrl(project, 'environments'),
          },
      this.attributesStep(project),
      {
        title: 'Create your first flag',
        description: 'A boolean switch or A/B variants, with targeting and gradual rollout.',
        done: this.flagsStore.flags().length > 0,
        action: 'New flag',
        path: projectPageUrl(project, 'flags'),
      },
      {
        title: 'Connect your Angular app',
        description: 'Generate an SDK key, then read flags as signals that update live.',
        done: this.keyCount() > 0,
        action: 'Create SDK key',
        path: projectPageUrl(project, 'environments'),
      },
    ];
  });

  protected readonly doneCount = computed(() => this.steps().filter((step) => step.done).length);

  /** The first step left to do, whose action is the page's primary button. */
  protected readonly nextStep = computed(() => this.steps().findIndex((step) => !step.done));

  /** Shows the steps once the project's data has loaded, so none flickers from todo to done. */
  protected readonly ready = computed(() =>
    [this.flagsStore, this.keysStore, this.attributesStore].every(
      (store) => store.status() === 'ready',
    ),
  );

  /** Done once the project lists something about its users beyond what it started with. */
  private attributesStep(project: string): SetupStep {
    const names = this.attributesStore.names();
    const done = names.some((name) => !DEFAULT_USER_ATTRIBUTES.some((attr) => attr.name === name));
    const shown = names.slice(0, ATTRIBUTES_NAMED);
    const rest = names.length - shown.length;
    const listed = listPhrase(rest > 0 ? [...shown, `${rest} more`] : shown);
    return {
      title: 'Describe your users',
      description: done
        ? `Flags can target ${listed}. Add or remove attributes any time.`
        : listed
          ? `Flags can target ${listed} so far. Add what else your app knows, such as plan or email.`
          : "Flags can't target anyone yet. Add what your app knows, such as userId, plan or email.",
      done,
      action: 'Add attributes',
      path: projectPageUrl(project, 'user-attributes'),
    };
  }
}
