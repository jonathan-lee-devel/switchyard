import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type {
  CreateEnvironmentDto,
  CreateFlagDto,
  EnvironmentDto,
  FlagDto,
  UpdateFlagDto,
} from '@jdevel/switchyard-common';
import { type Observable, firstValueFrom } from 'rxjs';
import { CurrentProject } from '../projects/current-project';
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
 * The open project's flags and environments as signals, shared by every screen in a
 * project. They load again when another project opens. Changes go through the API and
 * replace the flag here with what it answers, so the list stays the API's.
 */
@Injectable({ providedIn: 'root' })
export class FlagsStore {
  private readonly api = inject(FLAGS_API);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly project = inject(CurrentProject).key;

  // With no project open, the params are undefined and nothing loads.
  private readonly environmentsResource = rxResource({
    params: () => this.project() ?? undefined,
    stream: ({ params: project }) => this.api.listEnvironments(project),
  });
  private readonly flagsResource = rxResource({
    params: () => this.project() ?? undefined,
    stream: ({ params: project }) => this.api.listFlags(project),
  });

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
    const flag = await this.request(this.api.createFlag(this.openProject(), body));
    this.flagsResource.update((flags) => [...(flags ?? []), flag]);
    return flag;
  }

  async update(key: string, body: UpdateFlagDto): Promise<FlagDto> {
    const flag = await this.request(this.api.updateFlag(this.openProject(), key, body));
    this.flagsResource.update((flags) =>
      (flags ?? []).map((candidate) => (candidate.key === key ? flag : candidate)),
    );
    return flag;
  }

  /** Takes a flag out of one environment. The API deletes it once no environment has it. */
  async removeFlag(key: string, environment: string): Promise<void> {
    await this.request(this.api.removeFlag(this.openProject(), key, environment));
    this.flagsResource.update((flags) => removeEnvironment(flags ?? [], environment, key));
  }

  /**
   * Adds an environment, then reloads the flags, which the API copied into it when
   * asked to.
   */
  async createEnvironment(body: CreateEnvironmentDto): Promise<EnvironmentDto> {
    const environment = await this.request(this.api.createEnvironment(this.openProject(), body));
    this.environmentsResource.update((environments) => [...(environments ?? []), environment]);
    this.flagsResource.reload();
    return environment;
  }

  /** Deletes an environment, every flag's state in it and the flags in no other. */
  async deleteEnvironment(key: string): Promise<void> {
    await this.request(this.api.deleteEnvironment(this.openProject(), key));
    this.environmentsResource.update((environments) =>
      (environments ?? []).filter((env) => env.key !== key),
    );
    this.flagsResource.update((flags) => removeEnvironment(flags ?? [], key));
  }

  /** The open project's key. Changes happen in a project, so one must be open. */
  private openProject(): string {
    const project = this.project();
    if (!project) {
      throw new Error('Open a project first.');
    }
    return project;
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
