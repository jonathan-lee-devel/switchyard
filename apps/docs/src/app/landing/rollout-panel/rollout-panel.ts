import { Component, computed, signal } from '@angular/core';

interface Audience {
  readonly label: string;
  readonly percent: number;
}

/** Each row is one audience; a filled block is a slice of its users with the feature. */
const AUDIENCES: readonly Audience[] = [
  { label: 'Staff', percent: 100 },
  { label: 'Beta', percent: 100 },
  { label: 'Everyone', percent: 40 },
];

const BLOCKS_PER_ROW = 5;
/** The rollout shown: the widest audience still being ramped up. */
const ROLLOUT_PERCENT = 40;

/**
 * Hero illustration: a flag's rollout across its audiences. The kill switch is live,
 * so visitors can flip `new-checkout-flow` off and back on, the way an SSE push would.
 */
@Component({
  selector: 'app-rollout-panel',
  templateUrl: './rollout-panel.html',
  styleUrl: './rollout-panel.scss',
})
export class RolloutPanel {
  protected readonly killed = signal(false);

  protected readonly rows = computed(() =>
    AUDIENCES.map(({ label, percent: target }) => {
      const percent = this.killed() ? 0 : target;
      const filled = Math.round((percent / 100) * BLOCKS_PER_ROW);
      return {
        label,
        percent,
        blocks: Array.from({ length: BLOCKS_PER_ROW }, (_, i) => i < filled),
      };
    }),
  );

  protected readonly rollout = computed(() => (this.killed() ? 0 : ROLLOUT_PERCENT));

  protected toggleKillSwitch(): void {
    this.killed.update((killed) => !killed);
  }
}
