import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HealthStatus } from '@jdevel/switchyard-common';
import { FlagsStore } from '../../flags/flags-store';
import { InstanceHealthService } from '../../health/instance-health';
import { projectPageUrl } from '../../navigation';
import { CurrentProject } from '../../projects/current-project';
import { ProjectsStore } from '../../projects/projects-store';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { PageHeader } from '../../ui/page-header';

interface Readout {
  readonly label: string;
  readonly value: string;
  readonly tone?: 'primary' | 'accent' | 'danger';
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
  imports: [PageHeader, RouterLink],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
  host: { class: 'page' },
})
export class OverviewPage {
  private readonly health = inject(InstanceHealthService).state;
  private readonly flagsStore = inject(FlagsStore);
  private readonly keysStore = inject(SdkKeysStore);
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
          ? { label: 'API', value: 'Down', tone: 'danger', dot: true, spoken: 'Unreachable' }
          : {
              label: 'API',
              value: health.status,
              dot: true,
              tone:
                health.status === HealthStatus.Ok
                  ? 'primary'
                  : health.status === HealthStatus.Degraded
                    ? 'accent'
                    : 'danger',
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
  protected readonly ready = computed(
    () => this.flagsStore.status() === 'ready' && this.keysStore.status() === 'ready',
  );
}
