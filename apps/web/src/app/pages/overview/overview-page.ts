import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HealthStatus } from '@switchyard/common';
import { formatUptime } from '../../health/format-uptime';
import { InstanceHealthService } from '../../health/instance-health';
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

interface SetupStep {
  readonly title: string;
  readonly description: string;
  readonly action: string;
  readonly path: string;
}

@Component({
  selector: 'app-overview-page',
  imports: [PageHeader, RouterLink],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
  host: { class: 'page' },
})
export class OverviewPage {
  private readonly health = inject(InstanceHealthService).state;

  protected readonly readouts = computed((): readonly Readout[] => {
    const health = this.health();
    const notTracked = { value: '—', spoken: 'Not tracked yet' };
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

    return [
      api,
      {
        label: 'Uptime',
        ...(health.kind === 'up' ? { value: formatUptime(health.uptimeSeconds) } : notTracked),
      },
      // Counted once the flags and environments APIs exist.
      { label: 'Flags', ...notTracked },
      { label: 'Environments', ...notTracked },
    ];
  });

  protected readonly steps: readonly SetupStep[] = [
    {
      title: 'Create an environment',
      description: 'Development, staging, production: each keeps its own flag states.',
      action: 'New environment',
      path: '/environments',
    },
    {
      title: 'Create your first flag',
      description: 'A boolean switch or A/B variants, with targeting and gradual rollout.',
      action: 'New flag',
      path: '/flags',
    },
    {
      title: 'Connect your Angular app',
      description:
        'Create an SDK key for an environment, then read flags as signals that update live.',
      action: 'Create SDK key',
      path: '/environments',
    },
  ];
}
