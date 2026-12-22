import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { CreateSdkKeyDto, SdkKeyDto } from '@jdevel/switchyard-common';
import { type Observable, firstValueFrom, forkJoin, of } from 'rxjs';
import { FLAGS_API } from '../flags/flags-api';
import { FlagsStore, type LoadStatus, describeError } from '../flags/flags-store';
import { CurrentProject } from '../projects/current-project';

/** Keys by environment key. */
export type SdkKeysByEnvironment = Readonly<Record<string, readonly SdkKeyDto[]>>;

const NO_KEYS: readonly SdkKeyDto[] = [];

/** Whose keys to load: a project and its environments' keys. */
interface KeysParams {
  readonly project: string;
  readonly environments: readonly string[];
}

function sameParams(a: KeysParams | undefined, b: KeysParams | undefined): boolean {
  return (
    a?.project === b?.project &&
    a?.environments.length === b?.environments.length &&
    (a?.environments.every((key, i) => key === b?.environments[i]) ?? true)
  );
}

/**
 * The open project's SDK keys, by environment, as signals. They load once its
 * environments have, one request per environment, and again when environments are added
 * or deleted or another project opens. Creating
 * and revoking a key goes through the API and then changes the list here.
 */
@Injectable({ providedIn: 'root' })
export class SdkKeysStore {
  private readonly api = inject(FLAGS_API);
  private readonly flagsStore = inject(FlagsStore);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly project = inject(CurrentProject).key;

  private readonly params = computed(
    (): KeysParams | undefined => {
      const project = this.project();
      // Wait for the environments: until they load, the list would be empty.
      if (!project || this.flagsStore.status() !== 'ready') {
        return undefined;
      }
      return { project, environments: this.flagsStore.environments().map((env) => env.key) };
    },
    { equal: sameParams },
  );

  private readonly resource = rxResource({
    params: () => this.params(),
    stream: ({ params: { project, environments } }): Observable<SdkKeysByEnvironment> =>
      environments.length === 0
        ? of({})
        : forkJoin(
            Object.fromEntries(
              environments.map((key) => [key, this.api.listSdkKeys(project, key)]),
            ),
          ),
  });

  readonly byEnvironment = computed((): SdkKeysByEnvironment =>
    this.resource.hasValue() ? this.resource.value() : {},
  );

  readonly status = computed((): LoadStatus => {
    if (this.resource.error()) {
      return 'error';
    }
    return this.resource.hasValue() ? 'ready' : 'loading';
  });

  readonly loadError = computed(() => {
    const error = this.resource.error();
    return error ? describeError(error) : null;
  });

  /** The environment's keys, oldest first. */
  keysIn(environment: string): readonly SdkKeyDto[] {
    return this.byEnvironment()[environment] ?? NO_KEYS;
  }

  reload(): void {
    this.resource.reload();
  }

  /** Issues a key for one of the open project's environments. */
  async create(environment: string, body: CreateSdkKeyDto): Promise<SdkKeyDto> {
    const project = this.project();
    if (!project) {
      throw new Error('Open a project first.');
    }
    const created = await this.request(this.api.createSdkKey(project, environment, body));
    this.resource.update((all) => ({
      ...all,
      [environment]: [...(all?.[environment] ?? []), created],
    }));
    return created;
  }

  /** Revokes a key: the API refuses it from now on and ends the streams it opened. */
  async revoke(sdkKey: SdkKeyDto): Promise<void> {
    await this.request(this.api.revokeSdkKey(sdkKey.project, sdkKey.environment, sdkKey.id));
    this.resource.update((all) => ({
      ...all,
      [sdkKey.environment]: (all?.[sdkKey.environment] ?? []).filter(
        (candidate) => candidate.id !== sdkKey.id,
      ),
    }));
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
