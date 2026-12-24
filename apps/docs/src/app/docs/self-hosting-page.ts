import { Component } from '@angular/core';
import { SITE_LINKS } from '../landing/site-links';
import { CodePanel } from './code-panel';
import { DeploymentDiagram } from './deployment-diagram';
import { DOC_PAGES, type DocGroup, DocsLayout } from './docs-layout';
import * as samples from './self-hosting-samples';
import { Terminal } from './terminal';

/** The sidebar's groups, in page order. */
export const SELF_HOSTING_GROUPS: readonly DocGroup[] = [
  {
    label: 'Getting started',
    sections: [
      { id: 'what-you-need', title: 'What you need' },
      { id: 'quick-start', title: 'Quick start' },
    ],
  },
  {
    label: 'Environment variables',
    sections: [
      { id: 'api-variables', title: 'API' },
      { id: 'admin-portal-variables', title: 'Admin portal' },
    ],
  },
  {
    label: 'In production',
    sections: [
      { id: 'https', title: 'HTTPS' },
      { id: 'upgrades-and-backups', title: 'Upgrades and backups' },
      { id: 'health-and-limits', title: 'Health and limits' },
    ],
  },
];

/** How to run an instance: what it needs, its environment variables and its upkeep. */
@Component({
  selector: 'app-self-hosting-page',
  imports: [DocsLayout, DeploymentDiagram, CodePanel, Terminal],
  templateUrl: './self-hosting-page.html',
  styleUrl: './docs-content.scss',
})
export class SelfHostingPage {
  protected readonly groups = SELF_HOSTING_GROUPS;
  protected readonly samples = samples;
  protected readonly links = SITE_LINKS;
  protected readonly source = `${SITE_LINKS.docsSource}/self-hosting-page.html`;
  protected readonly next = DOC_PAGES.angularSdk;
}
