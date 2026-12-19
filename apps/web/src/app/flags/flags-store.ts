import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type {
  CreateEnvironmentDto,
  CreateFlagDto,
  EnvironmentDto,
  FlagDto,
  UpdateFlagDto,
} from '@switchyard/common';
import { type Observable, firstValueFrom } from 'rxjs';
import { removeEnvironment } from './flag-serving';
import { FLAGS_API } from './flags-api';

export type LoadStatus = 'loading' | 'ready' | 'error';

/** A message to show for a failed request. */
export function describeError(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Something went wrong. Try again.';
}

/**
 * Flags and environments as signals, shared by every flags screen. Changes go through
 * the API and replace the flag here with what it answers, so the list stays the API's.
 */
@Injectable({ providedIn: 'root' })
export class FlagsStore {
  private readonly api = inject(FLAGS_API);
  private readonly pendingTasks = inject(PendingTasks);

  private readonly environmentsResource = rxResource({
    stream: () => this.api.listEnvironments(),
  });
  private readonly flagsResource = rxResource({ stream: () => this.api.listFlags() });

  // value() throws in the error state, so ask hasValue() first.
  readonly environments = computed((): readonly EnvironmentDto[] =>
    this.environmentsResource.hasValue() ? this.environmentsResource.value() : [],
  );
  readonly flags = computed((): readonly FlagDto[] =>
    this.flagsResource.hasValue() ? this.flagsResource.value() : [],
  );

  /** Why the flags or environments could not load, or null. */
  readonly loadError = computed(() => {
    const error = this.flagsResource.error() ?? this.environmentsResource.error();
    return error ? describeError(error) : null;
  });

  readonly status = computed((): LoadStatus => {
    if (this.flagsResource.error() || this.environmentsResource.error()) {
      return 'error';
    }
    return this.flagsResource.hasValue() && this.environmentsResource.hasValue()
      ? 'ready'
      : 'loading';
  });

  reload(): void {
    this.environmentsResource.reload();
    this.flagsResource.reload();
  }

  async create(body: CreateFlagDto): Promise<FlagDto> {
    const flag = await this.request(this.api.createFlag(body));
    this.flagsResource.update((flags) => [...(flags ?? []), flag]);
    return flag;
  }

  async update(key: string, body: UpdateFlagDto): Promise<FlagDto> {
    const flag = await this.request(this.api.updateFlag(key, body));
    this.flagsResource.update((flags) =>
      (flags ?? []).map((candidate) => (candidate.key === key ? flag : candidate)),
    );
    return flag;
  }

  /** Takes a flag out of one environment. The API deletes it once no environment has it. */
  async removeFlag(key: string, environment: string): Promise<void> {
    await this.request(this.api.removeFlag(key, environment));
    this.flagsResource.update((flags) => removeEnvironment(flags ?? [], environment, key));
  }

  /**
   * Adds an environment, then reloads the flags, which the API copied into it when
   * asked to.
   */
  async createEnvironment(body: CreateEnvironmentDto): Promise<EnvironmentDto> {
    const environment = await this.request(this.api.createEnvironment(body));
    this.environmentsResource.update((environments) => [...(environments ?? []), environment]);
    this.flagsResource.reload();
    return environment;
  }

  /** Deletes an environment, every flag's state in it and the flags in no other. */
  async deleteEnvironment(key: string): Promise<void> {
    await this.request(this.api.deleteEnvironment(key));
    this.environmentsResource.update((environments) =>
      (environments ?? []).filter((env) => env.key !== key),
    );
    this.flagsResource.update((flags) => removeEnvironment(flags ?? [], key));
  }

  /** Awaits one answer, holding the app unstable meanwhile so tests and SSR wait for it. */
  private async request<T>(source: Observable<T>): Promise<T> {
    const done = this.pendingTasks.add();
    try {
      return await firstValueFrom(source);
    } finally {
      done();
    }
  }
}
