import { httpResource } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject } from '@angular/core';
import { type HealthResponseDto, HealthStatus } from '@jdevel/switchyard-common';

/** How often the admin re-checks the API while it is open. */
export const HEALTH_POLL_INTERVAL_MS = 30_000;

export type InstanceHealth =
  | { readonly kind: 'loading' }
  | { readonly kind: 'up'; readonly status: HealthStatus; readonly uptimeSeconds: number }
  | { readonly kind: 'unreachable' };

/** The colour that health shows in, as its `text-*` class names it. */
export function healthTone(health: InstanceHealth): 'go' | 'caution' | 'stop' {
  if (health.kind === 'loading') {
    return 'caution';
  }
  if (health.kind === 'unreachable' || health.status === HealthStatus.Down) {
    return 'stop';
  }
  return health.status === HealthStatus.Ok ? 'go' : 'caution';
}

/**
 * The self-hosted API's health, shared by the sidebar and the overview so the
 * admin makes one request per poll rather than one per component.
 */
@Injectable({ providedIn: 'root' })
export class InstanceHealthService {
  private readonly health = httpResource<HealthResponseDto>(() => '/api/health');

  readonly state = computed<InstanceHealth>(() => {
    // value() throws in the error state, so check for an error first.
    if (this.health.error()) {
      return { kind: 'unreachable' };
    }
    const body = this.health.hasValue() ? this.health.value() : undefined;
    if (!body) {
      return { kind: 'loading' };
    }
    return { kind: 'up', status: body.status, uptimeSeconds: body.uptimeSeconds };
  });

  constructor() {
    const timer = setInterval(() => this.health.reload(), HEALTH_POLL_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
