import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiStatus } from '../../api-status/api-status';
import { PixelSprite } from '../pixel-sprite/pixel-sprite';
import { SITE_LINKS } from '../site-links';

@Component({
  selector: 'app-site-footer',
  imports: [ApiStatus, PixelSprite, RouterLink],
  template: `
    <footer class="footer">
      <div class="container footer__inner">
        <div class="footer__brand">
          <app-pixel-sprite name="scout" [pixel]="2" />
          <span class="label">SWITCHYARD · FREE &amp; OPEN SOURCE</span>
          <span class="label footer__tagline">· GAME OVER FOR BAD DEPLOYS</span>
        </div>
        <app-api-status />
        <nav class="footer__links" aria-label="Footer">
          <a class="label" [routerLink]="links.docs">DOCS</a>
          <a class="label" [href]="links.changelog">CHANGELOG</a>
          <a class="label" [href]="links.license">LICENSE</a>
          <a class="label" [href]="links.github">GITHUB</a>
        </nav>
      </div>
    </footer>
  `,
  styles: `
    .footer {
      border-top: 2px solid var(--color-line);
      color: var(--color-muted);
    }

    .label {
      font-size: 12px;
    }

    .footer__inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 20px 32px;
      padding-block: 32px;
    }

    .footer__brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .footer__links {
      display: flex;
      gap: 32px;

      a:hover {
        color: var(--color-primary);
      }
    }

    /* The brand, the API's status and the links share one row. */
    @media (min-width: 768px) {
      .footer__inner {
        white-space: nowrap;
      }

      app-api-status {
        font-size: 12px;
        letter-spacing: var(--tracking-wide);
      }
    }

    /* Too narrow for all of it, even once the uptime has grown long. */
    @media (max-width: 1239px) {
      .footer__tagline {
        display: none;
      }
    }

    @media (max-width: 767px) {
      .footer__inner {
        flex-direction: column;
        align-items: flex-start;
        padding-block: 28px 40px;
      }

      .footer__links {
        flex-wrap: wrap;
        order: -1;
        gap: 12px 24px;
      }
    }

    @media (max-width: 359px) {
      .footer__links {
        column-gap: 10px;
      }
    }
  `,
})
export class SiteFooter {
  protected readonly links = SITE_LINKS;
}
