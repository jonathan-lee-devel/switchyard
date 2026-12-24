import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RolloutPanel } from '../rollout-panel/rollout-panel';
import { SITE_LINKS } from '../site-links';

@Component({
  selector: 'app-hero',
  imports: [RolloutPanel, RouterLink],
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  protected readonly links = SITE_LINKS;
}
