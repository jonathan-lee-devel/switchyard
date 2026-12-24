import { Component } from '@angular/core';
import { SITE_LINKS } from '../landing/site-links';
import { CodePanel } from './code-panel';
import { DOC_PAGES, type DocGroup, DocsLayout } from './docs-layout';
import * as samples from './samples';
import { Terminal } from './terminal';

/** The sidebar's groups, in page order. */
export const SDK_GROUPS: readonly DocGroup[] = [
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
      { id: 'user-attributes', title: 'User attributes' },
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

/** The Angular SDK's docs: install, guides and reference on one page. */
@Component({
  selector: 'app-angular-sdk-page',
  imports: [DocsLayout, CodePanel, Terminal],
  templateUrl: './angular-sdk-page.html',
  styleUrl: './docs-content.scss',
})
export class AngularSdkPage {
  protected readonly groups = SDK_GROUPS;
  protected readonly samples = samples;
  protected readonly options = CONFIG_OPTIONS;
  protected readonly members = SWITCHYARD_MEMBERS;
  protected readonly source = `${SITE_LINKS.docsSource}/angular-sdk-page.html`;
  protected readonly next = DOC_PAGES.selfHosting;
}
