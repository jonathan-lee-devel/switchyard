import { Component, computed, inject, input, output } from '@angular/core';
import { type EnvironmentDto, type FlagDto, FlagType } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { STRATEGY_LABELS, type ServingSummary, environmentState } from '../../flags/flag-serving';
import { HOUR_MS, timeAgo } from '../../flags/time';
import { Meter } from '../../ui/meter';
import { PixelIcon } from '../../ui/pixel-icon';
import { ToggleSwitch } from '../../ui/toggle-switch';

/** The dialogs a row's buttons open. */
export type FlagAction = 'rollout' | 'ab-test' | 'targeting' | 'kill' | 'delete';

const STRATEGY_ACTIONS = (['rollout', 'ab-test', 'targeting'] as const).map((kind) => ({
  kind,
  label: STRATEGY_LABELS[kind],
}));

/**
 * One flag in the flags table: its switch, name and key, what it serves in the selected
 * environment, and buttons for each strategy, the kill switch and taking it out of the
 * environment.
 */
@Component({
  selector: 'app-flag-row',
  imports: [Meter, PixelIcon, ToggleSwitch],
  templateUrl: './flag-row.html',
  styleUrl: './flag-row.scss',
  host: { role: 'row', class: 'flags-grid' },
})
export class FlagRow {
  readonly flag = input.required<FlagDto>();
  readonly environment = input.required<EnvironmentDto>();
  readonly summary = input.required<ServingSummary>();

  readonly action = output<FlagAction>();
  readonly enabledChange = output<boolean>();
  readonly restore = output();

  private readonly now = inject(CLOCK);
  protected readonly strategies = STRATEGY_ACTIONS;

  protected readonly state = computed(() => environmentState(this.flag(), this.environment().key));
  protected readonly killed = computed(() => this.state().killedAt !== null);

  protected readonly meta = computed(() => {
    const flag = this.flag();
    const type = flag.type === FlagType.Boolean ? 'boolean' : `${flag.values.length} variants`;
    const killedAt = this.state().killedAt;
    const now = this.now();
    const age = killedAt
      ? `killed ${timeAgo(killedAt, now)}`
      : now - Date.parse(flag.createdAt) < HOUR_MS
        ? 'new'
        : timeAgo(flag.updatedAt, now);
    return `${type} · ${age}`;
  });
}
