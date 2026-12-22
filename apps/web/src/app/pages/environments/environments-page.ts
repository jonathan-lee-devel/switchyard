import { Component, computed, inject, signal } from '@angular/core';
import type { EnvironmentDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { FlagsStore } from '../../flags/flags-store';
import { summarizeKeys } from '../../sdk-keys/sdk-key-format';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { EmptyState } from '../../ui/empty-state';
import { Meter } from '../../ui/meter';
import { PageHeader } from '../../ui/page-header';
import { DeleteEnvironmentDialog } from './delete-environment-dialog';
import { NewEnvironmentDialog } from './new-environment-dialog';
import { SdkKeysSection } from './sdk-keys-section';

type OpenDialog = { readonly kind: 'new' } | { readonly kind: 'delete'; readonly key: string };

/** How many flags are on in an environment, for its row. */
export function flagsOnSummary(on: number, total: number): string {
  if (total === 0) {
    return 'no flags';
  }
  if (on === total) {
    return 'all on';
  }
  return on === 0 ? 'all off' : `${total - on} off`;
}

/**
 * Lists environments with how many flags are on in each and how many SDK keys apps can
 * connect with, opens the dialogs that create and delete them, and below the list
 * manages each environment's keys.
 */
@Component({
  selector: 'app-environments-page',
  imports: [
    PageHeader,
    EmptyState,
    Meter,
    NewEnvironmentDialog,
    DeleteEnvironmentDialog,
    SdkKeysSection,
  ],
  templateUrl: './environments-page.html',
  styleUrl: './environments-page.scss',
  host: { class: 'page' },
})
export class EnvironmentsPage {
  protected readonly store = inject(FlagsStore);
  protected readonly keysStore = inject(SdkKeysStore);
  private readonly now = inject(CLOCK);

  protected readonly dialog = signal<OpenDialog | null>(null);

  protected readonly rows = computed(() => {
    const flags = this.store.flags();
    const now = this.now();
    return this.store.environments().map((env) => {
      const states = flags.flatMap((flag) => flag.environments[env.key] ?? []);
      const on = states.filter((state) => state.enabled && state.killedAt === null).length;
      const total = states.length;
      return {
        env,
        on,
        total,
        summary: flagsOnSummary(on, total),
        share: total === 0 ? 0 : (on / total) * 100,
        keys: summarizeKeys(this.keysStore.keysIn(env.key), now),
      };
    });
  });

  protected readonly deleting = computed((): EnvironmentDto | undefined => {
    const dialog = this.dialog();
    return dialog?.kind === 'delete'
      ? this.store.environments().find((env) => env.key === dialog.key)
      : undefined;
  });

  protected openNew(): void {
    this.dialog.set({ kind: 'new' });
  }

  protected openDelete(env: EnvironmentDto): void {
    this.dialog.set({ kind: 'delete', key: env.key });
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }
}
