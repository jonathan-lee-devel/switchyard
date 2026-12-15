import { Component, DOCUMENT, DestroyRef, computed, inject, signal } from '@angular/core';
import { type EnvironmentDto, environmentStreamPath } from '@switchyard/common';
import { FlagsStore } from '../../flags/flags-store';
import { EmptyState } from '../../ui/empty-state';
import { Meter } from '../../ui/meter';
import { PageHeader } from '../../ui/page-header';
import { DeleteEnvironmentDialog } from './delete-environment-dialog';
import { NewEnvironmentDialog } from './new-environment-dialog';

type OpenDialog = { readonly kind: 'new' } | { readonly kind: 'delete'; readonly key: string };

/** How long "Copied" shows on a stream's copy button. */
const COPIED_MS = 2000;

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
 * Lists environments with how many flags are on in each and the stream apps connect
 * to, and opens the dialogs that create and delete them.
 */
@Component({
  selector: 'app-environments-page',
  imports: [PageHeader, EmptyState, Meter, NewEnvironmentDialog, DeleteEnvironmentDialog],
  templateUrl: './environments-page.html',
  styleUrl: './environments-page.scss',
  host: { class: 'page' },
})
export class EnvironmentsPage {
  protected readonly store = inject(FlagsStore);
  private readonly document = inject(DOCUMENT);

  protected readonly dialog = signal<OpenDialog | null>(null);
  /** The environment whose stream URL was just copied, if any. */
  protected readonly copied = signal<string | null>(null);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly rows = computed(() => {
    const flags = this.store.flags();
    return this.store.environments().map((env) => {
      const on = flags.filter((flag) => {
        const state = flag.environments[env.key];
        return state !== undefined && state.enabled && state.killedAt === null;
      }).length;
      return {
        env,
        on,
        total: flags.length,
        summary: flagsOnSummary(on, flags.length),
        share: flags.length === 0 ? 0 : (on / flags.length) * 100,
        stream: environmentStreamPath(env.key),
      };
    });
  });

  protected readonly deleting = computed((): EnvironmentDto | undefined => {
    const dialog = this.dialog();
    return dialog?.kind === 'delete'
      ? this.store.environments().find((env) => env.key === dialog.key)
      : undefined;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  protected openNew(): void {
    this.dialog.set({ kind: 'new' });
  }

  protected openDelete(env: EnvironmentDto): void {
    this.dialog.set({ kind: 'delete', key: env.key });
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  /** Copies the stream's full URL: the admin serves the API under the same origin. */
  protected async copyStream(env: EnvironmentDto): Promise<void> {
    const url = new URL(environmentStreamPath(env.key), this.document.baseURI).href;
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(url);
    } catch {
      // Without clipboard access the path stays on screen to copy by hand.
      return;
    }
    this.copied.set(env.key);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(null), COPIED_MS);
  }
}
