import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type {
  CreateUserAttributeDto,
  UpdateUserAttributeDto,
  UserAttributeDto,
} from '@jdevel/switchyard-common';
import { type Observable, firstValueFrom } from 'rxjs';
import { FLAGS_API } from '../flags/flags-api';
import { type LoadStatus, describeError } from '../flags/flags-store';
import { CurrentProject } from '../projects/current-project';

/** What a new rollout or A/B test buckets by, when the project has it. */
const USUAL_BUCKET = 'userId';

/**
 * The open project's user attributes as signals: the ones its flags can target and bucket
 * by. They load again when another project opens, and the pickers `reload()` them as they
 * open, since "Manage attributes" adds to the list from another tab.
 */
@Injectable({ providedIn: 'root' })
export class UserAttributesStore {
  private readonly api = inject(FLAGS_API);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly project = inject(CurrentProject).key;

  private readonly resource = rxResource({
    params: () => this.project() ?? undefined,
    stream: ({ params: project }) => this.api.listUserAttributes(project),
  });

  /** Oldest first, as the API lists them. */
  readonly attributes = computed((): readonly UserAttributeDto[] =>
    this.resource.hasValue() ? this.resource.value() : [],
  );

  readonly names = computed(() => this.attributes().map((attr) => attr.name));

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

  /** What to bucket by until someone picks: `userId`, or the first attribute without it. */
  readonly defaultBucketBy = computed(() => {
    const names = this.names();
    return names.includes(USUAL_BUCKET) ? USUAL_BUCKET : (names[0] ?? USUAL_BUCKET);
  });

  /** The attribute's known values, or none for one that can be anything. */
  knownValues(name: string): readonly string[] {
    return this.attributes().find((attr) => attr.name === name)?.values ?? [];
  }

  reload(): void {
    this.resource.reload();
  }

  async create(body: CreateUserAttributeDto): Promise<UserAttributeDto> {
    const created = await this.request(this.api.createUserAttribute(this.openProject(), body));
    this.resource.update((attributes) => [...(attributes ?? []), created]);
    return created;
  }

  /** Changes an attribute's description and known values. Its name never changes. */
  async update(name: string, body: UpdateUserAttributeDto): Promise<UserAttributeDto> {
    const updated = await this.request(
      this.api.updateUserAttribute(this.openProject(), name, body),
    );
    this.resource.update((attributes) =>
      (attributes ?? []).map((attr) => (attr.name === name ? updated : attr)),
    );
    return updated;
  }

  /** Deletes an attribute. The API refuses while a flag uses it. */
  async remove(name: string): Promise<void> {
    await this.request(this.api.deleteUserAttribute(this.openProject(), name));
    this.resource.update((attributes) => (attributes ?? []).filter((attr) => attr.name !== name));
  }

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
