import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, map, of, startWith } from 'rxjs';
import { HealthService } from './health/health.service';

type ApiState =
  | { kind: 'loading' }
  | { kind: 'up'; status: string; uptimeSeconds: number }
  | { kind: 'unreachable' };

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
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
