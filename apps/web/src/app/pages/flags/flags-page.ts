import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto, FlagDto, UpdateFlagDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import {
  STRATEGY_LABELS,
  type ServingKind,
  describeServing,
  environmentState,
  inEnvironment,
} from '../../flags/flag-serving';
import { FlagsStore, describeError } from '../../flags/flags-store';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';
import { PixelIcon } from '../../ui/pixel-icon';
import { AbTestDialog } from './dialogs/ab-test-dialog';
import { DeleteFlagDialog } from './dialogs/delete-flag-dialog';
import { KillDialog } from './dialogs/kill-dialog';
import { NewFlagDialog } from './dialogs/new-flag-dialog';
import { RolloutDialog } from './dialogs/rollout-dialog';
import { TargetingDialog } from './dialogs/targeting-dialog';
import { EnvironmentSwitcher } from '../../ui/environment-switcher';
import { type FlagAction, FlagRow } from './flag-row';

type OpenDialog =
  { readonly kind: 'new' } | { readonly kind: FlagAction; readonly flagKey: string };

type StrategyFilter = 'all' | ServingKind;

const FILTERS: readonly { readonly value: StrategyFilter; readonly label: string }[] = [
  { value: 'all', label: 'All strategies' },
  { value: 'everyone', label: STRATEGY_LABELS.everyone },
  { value: 'rollout', label: STRATEGY_LABELS.rollout },
  { value: 'ab-test', label: STRATEGY_LABELS['ab-test'] },
  { value: 'targeting', label: STRATEGY_LABELS.targeting },
  { value: 'off', label: 'Off' },
  { value: 'killed', label: 'Killed' },
];

/**
 * Lists the flags in one environment and opens the dialogs that create, change and
 * delete them.
 */
@Component({
  selector: 'app-flags-page',
  imports: [
    PageHeader,
    EmptyState,
    FormsModule,
    PixelIcon,
    EnvironmentSwitcher,
    FlagRow,
    NewFlagDialog,
    RolloutDialog,
    AbTestDialog,
    TargetingDialog,
    KillDialog,
    DeleteFlagDialog,
  ],
  templateUrl: './flags-page.html',
  styleUrl: './flags-page.scss',
  host: { class: 'page' },
})
export class FlagsPage {
  protected readonly store = inject(FlagsStore);
  private readonly now = inject(CLOCK);

  protected readonly filters = FILTERS;
  protected readonly query = signal('');
  protected readonly filter = signal<StrategyFilter>('all');
  protected readonly dialog = signal<OpenDialog | null>(null);
  protected readonly actionError = signal<string | null>(null);

  /** Production first: it is where people come to check what users get. */
  protected readonly environmentKey = linkedSignal(() => {
    const environments = this.store.environments();
    return (environments.find((env) => env.production) ?? environments[0])?.key ?? '';
  });

  protected readonly environment = computed((): EnvironmentDto | undefined =>
    this.store.environments().find((env) => env.key === this.environmentKey()),
  );

  /** The flags in the selected environment. */
  protected readonly environmentFlags = computed(() => {
    const key = this.environmentKey();
    return this.store.flags().filter((flag) => inEnvironment(flag, key));
  });

  protected readonly rows = computed(() => {
    const environment = this.environment();
    if (!environment) {
      return [];
    }
    const query = this.query().trim().toLowerCase();
    const filter = this.filter();
    const now = this.now();
    return this.environmentFlags()
      .filter(
        (flag) => !query || flag.key.includes(query) || flag.name.toLowerCase().includes(query),
      )
      .map((flag) => ({
        flag,
        summary: describeServing(flag, environmentState(flag, environment.key), now),
      }))
      .filter((row) => filter === 'all' || row.summary.kind === filter);
  });

  /** The flag the open dialog edits, read fresh from the store. */
  protected readonly dialogFlag = computed((): FlagDto | undefined => {
    const dialog = this.dialog();
    return dialog && dialog.kind !== 'new'
      ? this.store.flags().find((flag) => flag.key === dialog.flagKey)
      : undefined;
  });

  protected openNew(): void {
    this.dialog.set({ kind: 'new' });
  }

  protected open(kind: FlagAction, flag: FlagDto): void {
    this.dialog.set({ kind, flagKey: flag.key });
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected setEnabled(flag: FlagDto, enabled: boolean): void {
    void this.change(flag, { enabled });
  }

  protected restore(flag: FlagDto): void {
    void this.change(flag, { killed: false });
  }

  private async change(flag: FlagDto, change: Omit<UpdateFlagDto, 'environment'>): Promise<void> {
    this.actionError.set(null);
    try {
      await this.store.update(flag.key, { environment: this.environmentKey(), ...change });
    } catch (error) {
      this.actionError.set(`${flag.name}: ${describeError(error)}`);
    }
  }
}
