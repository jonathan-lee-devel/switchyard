import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hero } from './hero/hero';
import { Levels } from './levels/levels';
import { SignalsSection } from './signals-section/signals-section';
import { SiteFooter } from './site-footer/site-footer';
import { SiteHeader } from './site-header/site-header';
import { SECTION_IDS, SITE_LINKS } from './site-links';

@Component({
  selector: 'app-landing-page',
  imports: [SiteHeader, Hero, Levels, SignalsSection, SiteFooter, RouterLink],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.scss',
})
export class LandingPage {
  protected readonly links = SITE_LINKS;
  protected readonly selfHostId = SECTION_IDS.selfHost;

  protected readonly stats = [
    { value: '$0', caption: 'Free forever, no paid plans' },
    { value: '100%', caption: 'Self-hosted on your own infra' },
    { value: '0 polling', caption: 'Flags stream live over SSE' },
    { value: '1 signal', caption: 'Per flag, native to Angular' },
  ] as const;
}
