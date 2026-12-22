import { Injectable, PendingTasks, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { CreateProjectDto, ProjectDto, UpdateProjectDto } from '@jdevel/switchyard-common';
import { type Observable, firstValueFrom } from 'rxjs';
import { FLAGS_API } from '../flags/flags-api';
import { type LoadStatus, describeError } from '../flags/flags-store';
import { CurrentProject } from './current-project';

/** Projects by name, ignoring case, as the API lists them. */
function byName(a: ProjectDto, b: ProjectDto): number {
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.key.localeCompare(b.key);
}

/**
 * Every project on the instance as signals, for the Projects page and the sidebar's
 * switcher. An instance may hold hundreds, which is still one small list, so they load
 * whole and the admin filters them here. Their counts change as the admin works in a
 * project, so the page and the switcher `reload()` when they open.
 */
@Injectable({ providedIn: 'root' })
export class ProjectsStore {
  private readonly api = inject(FLAGS_API);
  private readonly currentProject = inject(CurrentProject);
  private readonly pendingTasks = inject(PendingTasks);

  private readonly resource = rxResource({ stream: () => this.api.listProjects() });

  readonly projects = computed((): readonly ProjectDto[] =>
    this.resource.hasValue() ? this.resource.value() : [],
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

  /** The open project, once the list has it. */
  readonly current = computed((): ProjectDto | null => {
    const key = this.currentProject.key();
    return (key && this.projects().find((project) => project.key === key)) || null;
  });

  reload(): void {
    this.resource.reload();
  }

  /** Creates a project, which starts with the default environments. */
  async create(body: CreateProjectDto): Promise<ProjectDto> {
    const created = await this.request(this.api.createProject(body));
    this.resource.update((projects) => [...(projects ?? []), created].toSorted(byName));
    return created;
  }

  /** Renames a project. Its key never changes. */
  async update(key: string, body: UpdateProjectDto): Promise<ProjectDto> {
    const updated = await this.request(this.api.updateProject(key, body));
    this.resource.update((projects) =>
      (projects ?? []).map((project) => (project.key === key ? updated : project)).toSorted(byName),
    );
    return updated;
  }

  /** Deletes a project with everything in it, and stops opening it. */
  async remove(key: string): Promise<void> {
    await this.request(this.api.deleteProject(key));
    this.resource.update((projects) => (projects ?? []).filter((project) => project.key !== key));
    this.currentProject.forget(key);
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

/** Two letters that stand for a project in its mark: the first of two words, or of one. */
export function projectInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  const letters =
    words.length >= 2
      ? (words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')
      : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase() || '?';
}
