import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { version } from '@jdevel/switchyard-common/package.json';
import { SiteFooter } from '../landing/site-footer/site-footer';
import { SiteHeader } from '../landing/site-header/site-header';
import { SITE_LINKS } from '../landing/site-links';

/** One section of a docs page, as the sidebar lists it. */
export interface DocSection {
  readonly id: string;
  readonly title: string;
}

/** Sections the sidebar lists under one heading. */
export interface DocGroup {
  readonly label: string;
  readonly sections: readonly DocSection[];
}

/** A page of the docs. */
export interface DocPage {
  readonly title: string;
  readonly route: string;
  /** The version of what the page documents, if it has its own. */
  readonly version?: string;
}

/** The docs' pages, as the sidebar lists them. */
export const DOC_PAGES = {
  selfHosting: { title: 'Self-hosting', route: SITE_LINKS.selfHosting },
  // The SDK's version is read from @jdevel/switchyard-common, which is always released at the
  // same one, because this app doesn't depend on the SDK itself.
  angularSdk: { title: 'Angular SDK', route: SITE_LINKS.angularSdk, version },
} as const satisfies Record<string, DocPage>;

/**
 * The frame of a docs page: the site's header and footer, a sidebar that switches pages and
 * marks the section being read, and a way on to the next page. The page is its content.
 */
@Component({
  selector: 'app-docs-layout',
  imports: [SiteHeader, SiteFooter, RouterLink, RouterLinkActive],
  templateUrl: './docs-layout.html',
  styleUrl: './docs-layout.scss',
})
export class DocsLayout {
  /** The page's sections, in page order. Each `id` is a `<section>` in the content. */
  readonly groups = input.required<readonly DocGroup[]>();
  /** The page's source, for "Edit this page". */
  readonly source = input.required<string>();
  /** The page to read after this one. */
  readonly next = input.required<DocPage>();

  protected readonly pages: readonly DocPage[] = Object.values(DOC_PAGES);

  /** The section being read, which the sidebar marks. */
  protected readonly current = linkedSignal(() => this.groups()[0]?.sections[0]?.id ?? '');

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    const destroyRef = inject(DestroyRef);
    // In the browser, follow the reader: the section nearest the top of the viewport.
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          const top = entries
            .filter((entry) => entry.isIntersecting)
            .reduce<IntersectionObserverEntry | undefined>(
              (highest, entry) =>
                !highest || entry.boundingClientRect.top < highest.boundingClientRect.top
                  ? entry
                  : highest,
              undefined,
            );
          if (top) {
            this.current.set(top.target.id);
          }
        },
        { rootMargin: '-15% 0px -70% 0px' },
      );
      for (const section of host.nativeElement.querySelectorAll('section[id]')) {
        observer.observe(section);
      }
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
