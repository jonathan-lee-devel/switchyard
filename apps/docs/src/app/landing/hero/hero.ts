import { RouterLink } from '@angular/router';
import { Component } from '@angular/core';
import { GameScreen } from '../game-screen/game-screen';
import { SITE_LINKS } from '../site-links';

/** Decorative pixel stars behind the hero, positioned as a percentage of the hero box. */
const STARS = [
  { x: 53, y: 24, size: 4, tone: 'text' },
  { x: 51, y: 66, size: 2, tone: 'text' },
  { x: 47, y: 86, size: 4, tone: 'accent' },
  { x: 97, y: 6, size: 2, tone: 'text' },
  { x: 39, y: 28, size: 2, tone: 'text' },
  { x: 73, y: 93, size: 4, tone: 'primary' },
  { x: 25, y: 96, size: 2, tone: 'text' },
] as const;

@Component({
  selector: 'app-hero',
  imports: [GameScreen, RouterLink],
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  protected readonly links = SITE_LINKS;
  protected readonly stars = STARS;
}
