import { Component } from '@angular/core';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-settings-page',
  imports: [PageHeader],
  template: `
    <app-page-header
      heading="Settings"
      description="Configuration for this self-hosted instance."
    />
    <p class="notice">Nothing to configure yet.</p>
  `,
  host: { class: 'page page--spaced' },
})
export class SettingsPage {}
