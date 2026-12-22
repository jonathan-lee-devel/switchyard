import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hero } from './hero/hero';
import { Levels } from './levels/levels';
import { PixelSprite } from './pixel-sprite/pixel-sprite';
import { SignalsSection } from './signals-section/signals-section';
import { SiteFooter } from './site-footer/site-footer';
import { SiteHeader } from './site-header/site-header';
import { SECTION_IDS, SITE_LINKS } from './site-links';

@Component({
  selector: 'app-landing-page',
  imports: [SiteHeader, Hero, Levels, SignalsSection, SiteFooter, PixelSprite, RouterLink],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.scss',
})
export class LandingPage {
  protected readonly links = SITE_LINKS;
  protected readonly selfHostId = SECTION_IDS.selfHost;

  protected readonly stats = [
    { value: '$0', caption: 'FREE FOREVER, NO PAID PLANS', highlight: true },
    { value: '100%', caption: 'SELF-HOSTED ON YOUR OWN INFRA', highlight: false },
    { value: '0 POLLING', caption: 'FLAGS STREAM LIVE OVER SSE', highlight: false },
    { value: '1 SIGNAL', caption: 'PER FLAG, NATIVE TO ANGULAR', highlight: false },
  ] as const;
}
