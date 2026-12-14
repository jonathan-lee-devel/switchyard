import { Component, input } from '@angular/core';

/**
 * A page's title, in the display face, and the sentence that says what the page is for.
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
      gap: 24px 40px;
    }

    .page-header__text {
      display: flex;
      flex-direction: column;
      gap: 14px;
      max-width: 720px;
    }

    .page-header__title {
      font-family: var(--font-display);
      font-size: 20px;
      font-weight: 400;
      line-height: 28px;
      letter-spacing: var(--tracking-tight);
      text-transform: uppercase;
    }

    .page-header__description {
      font-size: 16px;
      line-height: 26px;
      color: var(--color-muted);
    }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
