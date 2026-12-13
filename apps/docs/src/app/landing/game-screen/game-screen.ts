import { Component, computed, signal } from '@angular/core';
import { PixelSprite } from '../pixel-sprite/pixel-sprite';
import type { SpriteName } from '../pixel-sprite/sprites';

interface Audience {
  readonly label: string;
  readonly percent: number;
  readonly sprite: SpriteName;
  readonly tone: 'accent' | 'primary';
}

/** Each row of the formation is one audience; a lit alien is a slice of users with the feature. */
const AUDIENCES: readonly Audience[] = [
  { label: 'STAFF', percent: 100, sprite: 'drone', tone: 'accent' },
  { label: 'BETA', percent: 100, sprite: 'scout', tone: 'primary' },
  { label: 'EVERYONE', percent: 40, sprite: 'jelly', tone: 'primary' },
];

const ALIENS_PER_ROW = 5;
const ROLLOUT_SEGMENTS = 10;
/** The rollout shown on screen: the widest audience still being ramped up. */
const ROLLOUT_PERCENT = 40;

/**
 * Hero illustration: a rollout drawn as an alien formation. The kill switch is live,
 * so visitors can flip `new-checkout-flow` off and back on, the way an SSE push would.
 */
@Component({
  selector: 'app-game-screen',
  imports: [PixelSprite],
  templateUrl: './game-screen.html',
  styleUrl: './game-screen.scss',
})
export class GameScreen {
  protected readonly killed = signal(false);

  protected readonly rows = computed(() =>
    AUDIENCES.map(({ label, sprite, tone, percent: target }) => {
      const percent = this.killed() ? 0 : target;
      const lit = Math.round((percent / 100) * ALIENS_PER_ROW);
      return {
        label,
        sprite,
        tone,
        percent,
        aliens: Array.from({ length: ALIENS_PER_ROW }, (_, i) => i < lit),
      };
    }),
  );

  protected readonly rollout = computed(() => (this.killed() ? 0 : ROLLOUT_PERCENT));

  protected readonly segments = computed(() =>
    Array.from({ length: ROLLOUT_SEGMENTS }, (_, i) => i < this.rollout() / ROLLOUT_SEGMENTS),
  );

  protected toggleKillSwitch(): void {
    this.killed.update((killed) => !killed);
  }
}
