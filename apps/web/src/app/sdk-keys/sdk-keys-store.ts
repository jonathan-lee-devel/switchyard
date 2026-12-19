import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { CreateSdkKeyDto, SdkKeyDto } from '@switchyard/common';
import { type Observable, firstValueFrom, forkJoin, of } from 'rxjs';
import { FLAGS_API } from '../flags/flags-api';
import { FlagsStore, type LoadStatus, describeError } from '../flags/flags-store';

/** Keys by environment key. */
export type SdkKeysByEnvironment = Readonly<Record<string, readonly SdkKeyDto[]>>;

const NO_KEYS: readonly SdkKeyDto[] = [];

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((key, i) => key === b[i]);
}

/**
 * Every environment's SDK keys as signals. They load once the environments have, one
 * request per environment, and again when environments are added or deleted. Creating
 * and revoking a key goes through the API and then changes the list here.
 */
@Injectable({ providedIn: 'root' })
export class SdkKeysStore {
  private readonly api = inject(FLAGS_API);
  private readonly flagsStore = inject(FlagsStore);
  private readonly pendingTasks = inject(PendingTasks);

  private readonly environmentKeys = computed(
    () => this.flagsStore.environments().map((env) => env.key),
    { equal: sameKeys },
  );

  private readonly resource = rxResource({
    params: () => this.environmentKeys(),
    stream: ({ params: keys }): Observable<SdkKeysByEnvironment> =>
      keys.length === 0
        ? of({})
        : forkJoin(Object.fromEntries(keys.map((key) => [key, this.api.listSdkKeys(key)]))),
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

  async create(environment: string, body: CreateSdkKeyDto): Promise<SdkKeyDto> {
    const created = await this.request(this.api.createSdkKey(environment, body));
    this.resource.update((all) => ({
      ...all,
      [environment]: [...(all?.[environment] ?? []), created],
    }));
    return created;
  }

  /** Revokes a key: the API refuses it from now on and ends the streams it opened. */
  async revoke(sdkKey: SdkKeyDto): Promise<void> {
    await this.request(this.api.revokeSdkKey(sdkKey.environment, sdkKey.id));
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
