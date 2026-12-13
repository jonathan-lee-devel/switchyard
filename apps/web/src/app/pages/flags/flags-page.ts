import { Component } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-flags-page',
  imports: [PageHeader, EmptyState],
  template: `
    <app-page-header
      heading="Flags"
      description="Switches, rollouts and A/B variants. A change here streams to every connected app over SSE, with no redeploy."
    />
    <app-empty-state heading="No flags yet" actionLabel="New flag">
      Create a flag to gate unfinished work, roll a feature out in waves, or split traffic between
      variants. The Angular SDK reads it as a signal.
    </app-empty-state>
  `,
  host: { class: 'page' },
})
export class FlagsPage {}
