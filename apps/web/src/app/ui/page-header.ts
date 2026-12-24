import { Component, input } from '@angular/core';

/**
 * A page's title and the sentence that says what the page is for.
 * Projected content, such as the page's main button, sits on the right.
 */
@Component({
  selector: 'app-page-header',
  template: `
    <div class="page-header__text">
      <h1 class="page-header__title">{{ heading() }}</h1>
      <p class="page-header__description">{{ description() }}</p>
    </div>
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px 40px;
    }

    .page-header__text {
      display: flex;
      flex: 0 1 700px;
      flex-direction: column;
      gap: 8px;
    }

    .page-header__title {
      font-size: 30px;
      font-weight: 600;
      line-height: 36px;
      letter-spacing: -0.025em;
    }

    .page-header__description {
      font-size: 16px;
      line-height: 24px;
      color: var(--color-slate);
    }

    @media (max-width: 899px) {
      .page-header__text {
        flex-basis: 100%;
      }

      .page-header__title {
        font-size: 28px;
        line-height: 34px;
      }
    }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
