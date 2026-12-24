import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiStatus } from '../../api-status/api-status';
import { SITE_LINKS } from '../site-links';

@Component({
  selector: 'app-site-footer',
  imports: [ApiStatus, RouterLink],
  template: `
    <footer class="footer">
      <div class="container footer__inner">
        <p>
          <strong class="footer__brand">Switchyard</strong> · Free &amp; open source
          <span class="footer__tagline">· No more bad deploys</span>
        </p>
        <app-api-status />
        <nav class="footer__links" aria-label="Footer">
          <a [routerLink]="links.docs">Docs</a>
          <a [href]="links.changelog">Changelog</a>
          <a [href]="links.license">License</a>
          <a [href]="links.github">GitHub</a>
        </nav>
      </div>
    </footer>
  `,
  styles: `
    .footer {
      border-top: 1px solid var(--color-rule);
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .footer__inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 20px 28px;
      padding-block: 32px;
    }

    .footer__brand {
      font-weight: 600;
      color: var(--color-ink);
    }

    .footer__links {
      display: flex;
      gap: 28px;
      font-weight: 500;
      color: var(--color-ink);

      a:hover {
        color: var(--color-link);
      }
    }

    /* The brand, the API's status and the links share one row, whose uptime may grow long. */
    @media (min-width: 768px) {
      .footer__inner {
        white-space: nowrap;
      }
    }

    @media (max-width: 959px) {
      .footer__tagline {
        display: none;
      }
    }

    @media (max-width: 767px) {
      .footer__inner {
        flex-direction: column;
        align-items: flex-start;
        padding-block: 28px 36px;
      }

      .footer__links {
        order: -2;
        gap: 24px;
        font-size: 15px;
      }

      app-api-status {
        order: -1;
      }
    }

    @media (max-width: 339px) {
      .footer__links {
        gap: 16px;
      }
    }
  `,
})
export class SiteFooter {
  protected readonly links = SITE_LINKS;
}
