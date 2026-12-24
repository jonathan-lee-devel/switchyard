import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith } from 'rxjs';
import { HealthService } from '../health/health.service';

type ApiState =
  | { kind: 'loading' }
  | { kind: 'up'; status: string; uptimeSeconds: number }
  | { kind: 'unreachable' };

/** Readout of the self-hosted Switchyard API's health. */
@Component({
  selector: 'app-api-status',
  template: `
    @let state = api();
    @switch (state.kind) {
      @case ('loading') {
        <span class="api-status"> <span class="status-dot"></span> Checking API… </span>
      }
      @case ('unreachable') {
        <span class="api-status api-status--down">
          <span class="status-dot"></span> API unreachable
        </span>
      }
      @case ('up') {
        <span class="api-status api-status--up">
          <span class="status-dot"></span>
          API {{ state.status }} (up {{ state.uptimeSeconds }}s)
        </span>
      }
    }
  `,
  styles: `
    .api-status {
      --dot: var(--color-caution);

      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .api-status--up {
      --dot: var(--color-go);
    }

    .api-status--down {
      --dot: var(--color-stop);
    }

    .status-dot {
      color: var(--dot);
    }
  `,
  host: { role: 'status' },
})
export class ApiStatus {
  private readonly healthService = inject(HealthService);

  protected readonly api = toSignal(
    this.healthService.getHealth().pipe(
      map((h): ApiState => ({ kind: 'up', status: h.status, uptimeSeconds: h.uptimeSeconds })),
      catchError(() => of<ApiState>({ kind: 'unreachable' })),
      startWith<ApiState>({ kind: 'loading' }),
    ),
    { requireSync: true },
  );
}
