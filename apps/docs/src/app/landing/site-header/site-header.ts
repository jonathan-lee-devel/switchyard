import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DOCUMENT,
  type ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PixelSprite } from '../pixel-sprite/pixel-sprite';
import { SECTION_IDS, SITE_LINKS } from '../site-links';

export interface MenuItem {
  readonly label: string;
  readonly description: string;
  /** In-page section of the landing page to scroll to. */
  readonly fragment?: string;
  /** A page of this site. Otherwise `href` is followed. */
  readonly route?: string;
  readonly href?: string;
  readonly starred?: boolean;
}

export const MENU_ITEMS: readonly MenuItem[] = [
  {
    label: 'FEATURES',
    description: 'Flags · Rollouts · A/B tests',
    fragment: SECTION_IDS.features,
  },
  { label: 'SELF-HOST', description: 'Your servers, your data', fragment: SECTION_IDS.selfHost },
  { label: 'DOCS', description: 'Angular SDK, signals & SSE', route: SITE_LINKS.docs },
  { label: 'CHANGELOG', description: 'What shipped, by release', href: SITE_LINKS.changelog },
  {
    label: 'GITHUB',
    description: 'Source, issues & releases',
    href: SITE_LINKS.github,
    starred: true,
  },
];

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, NgTemplateOutlet, PixelSprite],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
  host: {
    '(document:keydown.escape)': 'closeMenu()',
  },
})
export class SiteHeader {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly links = SITE_LINKS;
  protected readonly sections = SECTION_IDS;
  protected readonly items = MENU_ITEMS;

  protected readonly menuOpen = signal(false);
  protected readonly selectedIndex = signal(0);

  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly menuLinks = viewChildren<ElementRef<HTMLAnchorElement>>('menuLink');

  constructor() {
    // Lock page scrolling behind the full-screen menu.
    effect(() => {
      this.document.body.style.overflow = this.menuOpen() ? 'hidden' : '';
    });
  }

  openMenu(): void {
    this.selectedIndex.set(0);
    this.menuOpen.set(true);
    afterNextRender(() => this.focusItem(0), { injector: this.injector });
  }

  closeMenu(): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    // The menu button stays rendered behind the overlay, so focus can return to it right away.
    this.menuButton()?.nativeElement.focus();
  }

  /** Arcade-style selection: arrow keys move the cursor between menu items. */
  protected onMenuKeydown(event: KeyboardEvent): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const count = this.items.length;
    this.focusItem((this.selectedIndex() + step + count) % count);
  }

  protected select(index: number): void {
    this.selectedIndex.set(index);
  }

  private focusItem(index: number): void {
    this.selectedIndex.set(index);
    this.menuLinks()[index]?.nativeElement.focus();
  }
}
