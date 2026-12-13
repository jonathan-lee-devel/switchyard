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
    <p class="settings__empty">Nothing to configure yet.</p>
  `,
  styles: `
    .settings__empty {
      padding-block: 24px;
      border-block: 2px solid var(--color-line);
      color: var(--color-muted);
    }
  `,
  host: { class: 'page' },
})
export class SettingsPage {}
