import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, tap } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { DOCS_URL } from '../links';
import { NAV_GROUPS, findNavLocation } from '../navigation';
import { PixelAlien } from '../ui/pixel-alien';
import { InstanceStatus } from './instance-status';

/**
 * The admin's frame: a sidebar of sections and the instance's status, a top
 * bar with breadcrumbs, and the current page. Below 900px the sidebar becomes
 * a drawer behind the menu button.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PixelAlien, InstanceStatus],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: {
    '(document:keydown.escape)': 'closeNav()',
  },
})
export class Shell {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly groups = NAV_GROUPS;
  protected readonly docsUrl = DOCS_URL;
  protected readonly navOpen = signal(false);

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

  protected toggleNav(): void {
    this.navOpen.update((open) => !open);
  }

  protected closeNav(): void {
    this.navOpen.set(false);
  }

  protected signOut(): void {
    void this.auth.signOut();
  }
}
