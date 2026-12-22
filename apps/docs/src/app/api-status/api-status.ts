import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith } from 'rxjs';
import { HealthService } from '../health/health.service';

type ApiState =
  | { kind: 'loading' }
  | { kind: 'up'; status: string; uptimeSeconds: number }
  | { kind: 'unreachable' };

/** Arcade-style readout of the self-hosted Switchyard API's health. */
@Component({
  selector: 'app-api-status',
  template: `
    @let state = api();
    @switch (state.kind) {
      @case ('loading') {
        <span class="api-status"> <span class="pixel-dot text-accent"></span> Checking API… </span>
      }
      @case ('unreachable') {
        <span class="api-status api-status--down">
          <span class="pixel-dot text-danger"></span> API unreachable
        </span>
      }
      @case ('up') {
        <span class="api-status api-status--up">
          <span class="pixel-dot pixel-dot--glow text-primary"></span>
          API {{ state.status }} (up {{ state.uptimeSeconds }}s)
        </span>
      }
    }
  `,
  styles: `
    /* On the host, so the place it is shown can set its own size. */
    :host {
      font-size: 14px;
      letter-spacing: 0.1em;
    }

    .api-status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-label);
      text-transform: uppercase;
      color: var(--color-muted);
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
