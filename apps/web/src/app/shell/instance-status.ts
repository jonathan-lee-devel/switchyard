import { Component, computed, inject } from '@angular/core';
import { formatUptime } from '../health/format-uptime';
import { InstanceHealthService, healthTone } from '../health/instance-health';

/** The sidebar's footer: whether this instance's API answers, and for how long it has been up. */
@Component({
  selector: 'app-instance-status',
  template: `
    @let health = state();
    <span class="status-dot" [class]="'text-' + tone()"></span>
    <p class="instance-status__text">
      @switch (health.kind) {
        @case ('loading') {
          Checking API…
        }
        @case ('unreachable') {
          API unreachable
          <span class="instance-status__detail instance-status__detail--below">
            retrying every 30s
          </span>
        }
        @case ('up') {
          API {{ health.status }}
          <span class="instance-status__detail">· up {{ uptime() }}</span>
        }
      }
    </p>
  `,
  styles: `
    :host {
      display: flex;
      align-items: baseline;
      gap: 10px;
      font-size: 13px;
      line-height: 18px;
    }

    .instance-status__text {
      font-weight: 500;
    }

    .instance-status__detail {
      font-weight: 400;
      color: var(--color-slate);
    }

    .instance-status__detail--below {
      display: block;
    }
  `,
  host: { role: 'status' },
})
export class InstanceStatus {
  protected readonly state = inject(InstanceHealthService).state;

  protected readonly tone = computed(() => healthTone(this.state()));

  protected readonly uptime = computed(() => {
    const health = this.state();
    return health.kind === 'up' ? formatUptime(health.uptimeSeconds) : '';
  });
}
