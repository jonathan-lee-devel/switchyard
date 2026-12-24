import { Component, type ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { DOCS_URL } from '../links';
import { INSTANCE_NAV, PROJECT_NAV, findNavLocation } from '../navigation';
import { CurrentProject } from '../projects/current-project';
import { ProjectsStore } from '../projects/projects-store';
import { Brand } from '../ui/brand';
import { Icon } from '../ui/icon';
import { InstanceStatus } from './instance-status';
import { ProjectSwitcher } from './project-switcher';

/**
 * The admin's frame: a sidebar with the open project's switcher and pages, the
 * instance's pages and its status, a top bar with breadcrumbs, and the current page.
 * Before any project exists, the sidebar has only the instance's pages. Below 900px the
 * sidebar becomes a drawer behind the menu button.
 */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    Brand,
    Icon,
    InstanceStatus,
    ProjectSwitcher,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: {
    '(document:keydown.escape)': 'closeNav()',
  },
})
export class Shell {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  private readonly projects = inject(ProjectsStore);

  protected readonly projectNav = PROJECT_NAV;
  protected readonly instanceNav = INSTANCE_NAV;
  /**
   * Instance pages are active on their own path only: Projects stays unmarked inside a
   * project, whose URLs also start with `/projects`.
   */
  protected readonly exactPath: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  /** The open project, whose pages the sidebar lists. */
  protected readonly projectKey = inject(CurrentProject).key;
  protected readonly docsUrl = DOCS_URL;
  protected readonly navOpen = signal(false);
  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      // Following a link inside the drawer closes it.
      tap(() => this.navOpen.set(false)),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly location = computed(() => findNavLocation(this.url()));

  /** The project page you are on, which the switcher keeps when you change project. */
  protected readonly projectSection = computed(() => {
    const location = this.location();
    return location?.scope === 'project' ? location.item.path : 'overview';
  });

  protected readonly crumbs = computed((): readonly string[] => {
    const location = this.location();
    if (!location) {
      return [];
    }
    if (location.scope === 'instance') {
      return ['Instance', location.item.label];
    }
    const project = this.projects
      .projects()
      .find((candidate) => candidate.key === location.project);
    return [project?.name ?? location.project, location.item.label];
  });

  protected toggleNav(): void {
    this.navOpen.update((open) => !open);
  }

  protected closeNav(): void {
    this.navOpen.set(false);
  }

  /** Closes the drawer from inside it, which would otherwise leave focus on a hidden button. */
  protected closeNavAndFocus(): void {
    this.closeNav();
    this.menuButton().nativeElement.focus();
  }

  protected signOut(): void {
    void this.auth.signOut();
  }
}
