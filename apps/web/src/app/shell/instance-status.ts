import { Component, computed, inject } from '@angular/core';
import { HealthStatus } from '@jdevel/switchyard-common';
import { formatUptime } from '../health/format-uptime';
import { InstanceHealthService } from '../health/instance-health';

/** The sidebar's footer: whether this instance's API answers, and for how long it has been up. */
@Component({
  selector: 'app-instance-status',
  template: `
    @let health = state();
    <p class="instance-status__line">
      @switch (health.kind) {
        @case ('loading') {
          <span class="status-dot text-accent"></span> Checking API…
        }
        @case ('unreachable') {
          <span class="status-dot text-danger"></span> API unreachable
        }
        @case ('up') {
          <span class="status-dot status-dot--glow" [class]="statusClass()"></span>
          API {{ health.status }}
        }
      }
    </p>
    @if (detail(); as text) {
      <p class="instance-status__detail">{{ text }}</p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .instance-status__line {
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-label);
      font-size: 12px;
      line-height: 16px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .instance-status__detail {
      padding-left: 16px;
      font-size: 12px;
      line-height: 18px;
      color: var(--color-muted);
    }
  `,
  host: { role: 'status' },
})
export class InstanceStatus {
  protected readonly state = inject(InstanceHealthService).state;

  protected readonly statusClass = computed(() => {
    const health = this.state();
    if (health.kind !== 'up') {
      return '';
    }
    return health.status === HealthStatus.Ok
      ? 'text-primary'
      : health.status === HealthStatus.Degraded
        ? 'text-accent'
        : 'text-danger';
  });

  protected readonly detail = computed(() => {
    const health = this.state();
    if (health.kind === 'up') {
      return `up ${formatUptime(health.uptimeSeconds)}`;
    }
    return health.kind === 'unreachable' ? 'retrying every 30s' : null;
  });
}
