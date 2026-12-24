import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { EnvironmentDto, ProjectDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { projectHome } from '../../projects/project-guards';
import { ProjectsStore, projectInitials } from '../../projects/projects-store';
import { CurrentProject } from '../../projects/current-project';
import { matchesProject } from '../../shell/project-switcher';
import { EmptyState } from '../../ui/empty-state';
import { Icon } from '../../ui/icon';
import { PageHeader } from '../../ui/page-header';
import { DeleteProjectDialog } from './delete-project-dialog';
import { EditProjectDialog } from './edit-project-dialog';
import { NewProjectDialog } from './new-project-dialog';

type OpenDialog =
  | { readonly kind: 'new' }
  | { readonly kind: 'edit'; readonly key: string }
  | { readonly kind: 'delete'; readonly key: string };

/** How the list can be ordered. */
export type ProjectSort = 'name' | 'newest' | 'flags';

/** The orders the sort menu offers, as it names them. */
export const PROJECT_SORTS: readonly { readonly value: ProjectSort; readonly label: string }[] = [
  { value: 'name', label: 'Name A–Z' },
  { value: 'newest', label: 'Newest first' },
  { value: 'flags', label: 'Most flags' },
];

function byName(a: ProjectDto, b: ProjectDto): number {
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.key.localeCompare(b.key);
}

const COMPARE: Readonly<Record<ProjectSort, (a: ProjectDto, b: ProjectDto) => number>> = {
  name: byName,
  newest: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || byName(a, b),
  flags: (a, b) => b.flagCount - a.flagCount || byName(a, b),
};

/** How many environment tags a row shows before it sums up the rest as `+N`. */
export const ENVIRONMENT_TAG_LIMIT = 3;

/** The environments a row names, and how many more it leaves out. */
export function environmentTags(environments: readonly EnvironmentDto[]): {
  readonly shown: readonly EnvironmentDto[];
  readonly more: number;
} {
  if (environments.length <= ENVIRONMENT_TAG_LIMIT) {
    return { shown: environments, more: 0 };
  }
  const shown = environments.slice(0, ENVIRONMENT_TAG_LIMIT - 1);
  return { shown, more: environments.length - shown.length };
}

/** `projects` in the given order; ties go by name. */
export function sortProjects(projects: readonly ProjectDto[], order: ProjectSort): ProjectDto[] {
  return projects.toSorted(COMPARE[order]);
}

/** When a project was created: `today`, or a date such as `Dec 14, 2026`. */
export function createdLabel(createdAt: string, now: number): string {
  const created = new Date(createdAt);
  if (created.toDateString() === new Date(now).toDateString()) {
    return 'today';
  }
  return created.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Every project on the instance, to find, open, create, rename and delete them. The
 * switcher's "+ New project" lands here with `?new=1`, which opens the dialog.
 */
@Component({
  selector: 'app-projects-page',
  imports: [
    PageHeader,
    EmptyState,
    FormsModule,
    Icon,
    RouterLink,
    NewProjectDialog,
    EditProjectDialog,
    DeleteProjectDialog,
  ],
  templateUrl: './projects-page.html',
  styleUrl: './projects-page.scss',
  host: { class: 'page' },
})
export class ProjectsPage {
  protected readonly store = inject(ProjectsStore);
  protected readonly currentKey = inject(CurrentProject).key;
  private readonly now = inject(CLOCK);
  private readonly router = inject(Router);

  protected readonly orders = PROJECT_SORTS;
  protected readonly query = signal('');
  protected readonly order = signal<ProjectSort>('name');
  protected readonly dialog = signal<OpenDialog | null>(null);

  protected readonly rows = computed(() => {
    const now = this.now();
    return sortProjects(
      this.store.projects().filter((project) => matchesProject(project, this.query())),
      this.order(),
    ).map((project) => ({
      project,
      initials: projectInitials(project.name),
      current: project.key === this.currentKey(),
      tags: environmentTags(project.environments),
      created: createdLabel(project.createdAt, now),
      home: projectHome(project.key),
    }));
  });

  /** The project the edit or delete dialog is about, while it still exists. */
  protected readonly selected = computed((): ProjectDto | undefined => {
    const dialog = this.dialog();
    return dialog && dialog.kind !== 'new'
      ? this.store.projects().find((project) => project.key === dialog.key)
      : undefined;
  });

  constructor() {
    // Counts change as the admin works in a project, so read them again on arrival.
    this.store.reload();
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((params) => {
        if (params.get('new') !== null) {
          this.openNew();
          // Drop the parameter, so reloading or going back doesn't open the dialog again.
          void this.router.navigate([], {
            queryParams: { new: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      });
  }

  protected openNew(): void {
    this.dialog.set({ kind: 'new' });
  }

  protected openEdit(project: ProjectDto): void {
    this.dialog.set({ kind: 'edit', key: project.key });
  }

  protected openDelete(project: ProjectDto): void {
    this.dialog.set({ kind: 'delete', key: project.key });
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }
}
