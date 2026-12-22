import { Component } from '@angular/core';
import { SECTION_IDS } from '../site-links';

@Component({
  selector: 'app-levels',
  templateUrl: './levels.html',
  styleUrl: './levels.scss',
})
export class Levels {
  protected readonly sectionId = SECTION_IDS.features;

  protected readonly toggles = [
    { flag: 'dark-launch-search', on: true },
    { flag: 'legacy-billing', on: false },
  ] as const;

  protected readonly waves = [
    { percent: 1, height: 6, state: 'done' },
    { percent: 10, height: 16, state: 'done' },
    { percent: 25, height: 32, state: 'current' },
    { percent: 50, height: 44, state: 'next' },
    { percent: 100, height: 56, state: 'next' },
  ] as const;

  /** `length` is the bar's, as a share of the winner's. */
  protected readonly variants = [
    { name: 'A', conversion: '3.1%', length: 0.7, winner: false },
    { name: 'B', conversion: '4.6%', length: 1, winner: true },
  ] as const;
}
