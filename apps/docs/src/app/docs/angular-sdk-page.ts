import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { version } from '@jdevel/switchyard-common/package.json';
import { SiteFooter } from '../landing/site-footer/site-footer';
import { SiteHeader } from '../landing/site-header/site-header';
import { SECTION_IDS, SITE_LINKS } from '../landing/site-links';
import { CodePanel } from './code-panel';
import { CopyButton } from './copy-button';
import * as samples from './samples';

/** One section of the page, as the sidebar lists it. */
export interface DocSection {
  readonly id: string;
  readonly title: string;
}

/** The sidebar's groups, in page order. */
export const DOC_GROUPS: readonly { readonly label: string; readonly sections: DocSection[] }[] = [
  {
    label: 'Getting started',
    sections: [
      { id: 'install', title: 'Install' },
      { id: 'quick-start', title: 'Quick start' },
    ],
  },
  {
    label: 'Guides',
    sections: [
      { id: 'typed-flags', title: 'Typed flags' },
      { id: 'current-user', title: 'The current user' },
      { id: 'loading', title: 'Loading and status' },
      { id: 'ssr', title: 'Server-side rendering' },
      { id: 'testing', title: 'Testing' },
    ],
  },
  {
    label: 'Reference',
    sections: [
      { id: 'provide-switchyard', title: 'provideSwitchyard()' },
      { id: 'switchyard', title: 'Switchyard' },
      { id: 'how-it-works', title: 'How it works' },
    ],
  },
];

const SECTIONS = DOC_GROUPS.flatMap((group) => group.sections);

/** A section's number, `01` to `10`, as its heading shows it. */
export function sectionNumber(id: string): string {
  return String(SECTIONS.findIndex((section) => section.id === id) + 1).padStart(2, '0');
}

/** The options `provideSwitchyard()` takes, for the reference table. */
export const CONFIG_OPTIONS = [
  {
    name: 'sdkKey',
    default: 'required',
    description: "The environment's SDK key, sysdk_…. Anything else throws at once.",
  },
  { name: 'baseUrl', default: "app's origin", description: 'Where the Switchyard API is.' },
  { name: 'context', default: '{}', description: 'Who flags are evaluated for, until identify().' },
  {
    name: 'waitForFlagsMs',
    default: 'none',
    description: "How long the app's start may wait for flags.",
  },
  {
    name: 'serverTimeoutMs',
    default: '1000',
    description: 'How long a server render waits for flags. 0 renders defaults.',
  },
  { name: 'serverBaseUrl', default: 'baseUrl', description: 'Where the server reaches the API.' },
] as const;

/** The members of `Switchyard`, for the reference table. */
export const SWITCHYARD_MEMBERS = [
  { name: 'flag(key, defaultValue?)', returns: 'Signal<boolean>' },
  {
    name: 'variant(key, defaultValue?)',
    returns: 'Signal<string>, or | undefined without a default',
  },
  { name: 'evaluation(key)', returns: 'Signal<Evaluation | null>' },
  { name: 'identify(context)', returns: 'Sets the user flags are evaluated for' },
  { name: 'context', returns: 'Signal<EvaluationContext>' },
  { name: 'ready', returns: 'Signal<boolean>' },
  { name: 'status', returns: 'Signal<SwitchyardStatus>' },
  { name: 'whenReady(timeoutMs?)', returns: 'Promise<boolean>' },
] as const;

/**
 * The Angular SDK's docs: install, guides and reference on one page, with a sidebar
 * that marks the section being read.
 */
@Component({
  selector: 'app-angular-sdk-page',
  imports: [SiteHeader, SiteFooter, CodePanel, CopyButton, RouterLink],
  templateUrl: './angular-sdk-page.html',
  styleUrl: './angular-sdk-page.scss',
})
export class AngularSdkPage {
  /**
   * The SDK's version. It is read from @jdevel/switchyard-common, which is always released
   * at the same one, because this app doesn't depend on the SDK itself.
   */
  protected readonly version = version;
  protected readonly groups = DOC_GROUPS;
  protected readonly samples = samples;
  protected readonly options = CONFIG_OPTIONS;
  protected readonly members = SWITCHYARD_MEMBERS;
  protected readonly links = SITE_LINKS;
  protected readonly selfHostId = SECTION_IDS.selfHost;
  protected readonly number = sectionNumber;

  /** The section being read, which the sidebar marks. */
  protected readonly current = signal(SECTIONS[0]?.id ?? '');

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
