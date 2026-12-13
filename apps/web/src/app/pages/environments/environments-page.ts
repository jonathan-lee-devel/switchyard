import { Component } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-environments-page',
  imports: [PageHeader, EmptyState],
  template: `
    <app-page-header
      heading="Environments"
      description="Development, staging, production: each environment keeps its own state for every flag."
    />
    <app-empty-state heading="No environments yet" actionLabel="New environment">
      Add an environment for each place your app runs, so you can turn a flag on in staging while it
      stays off in production.
    </app-empty-state>
  `,
  host: { class: 'page' },
})
export class EnvironmentsPage {}
