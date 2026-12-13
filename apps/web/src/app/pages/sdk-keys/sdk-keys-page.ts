import { Component } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-sdk-keys-page',
  imports: [PageHeader, EmptyState],
  template: `
    <app-page-header
      heading="SDK keys"
      description="Keys your apps use to connect to this instance and receive flag updates over SSE."
    />
    <app-empty-state heading="No SDK keys yet" actionLabel="Create SDK key">
      Each key belongs to one environment. Give it to the Angular SDK and your app reads that
      environment's flags as signals.
    </app-empty-state>
  `,
  host: { class: 'page' },
})
export class SdkKeysPage {}
