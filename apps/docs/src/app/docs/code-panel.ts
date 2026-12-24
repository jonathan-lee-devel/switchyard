import { Component, computed, input } from '@angular/core';
import { highlight } from '../landing/signals-section/highlight';

/** A code sample under its file's name, highlighted. */
@Component({
  selector: 'app-code-panel',
  template: `
    <figure class="code-panel">
      <figcaption class="code-panel__file">{{ file() }}</figcaption>
      <pre
        class="code"
      ><code>@for (line of lines(); track $index) {<span class="code__line">@for (token of line; track $index) {<span [class]="'tok tok--' + token.kind">{{ token.text }}</span>}</span>}</code></pre>
    </figure>
  `,
  styles: `
    :host {
      display: block;
    }

    .code-panel {
      margin: 0;
      overflow: hidden;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-card);
      background-color: var(--color-panel);
    }

    .code-panel__file {
      padding: 12px 24px;
      border-bottom: 1px solid rgb(255 255 255 / 12%);
      font-family: var(--font-code);
      font-size: 13px;
      line-height: 18px;
      color: var(--color-code-muted);
    }

    .code {
      padding: 20px 24px 22px;
    }

    @media (max-width: 767px) {
      .code-panel__file {
        padding-block: 10px;
      }

      .code {
        padding-block: 18px 16px;
      }
    }
  `,
})
export class CodePanel {
  /** The file the sample would live in, shown in the panel's bar. */
  readonly file = input.required<string>();
  readonly code = input.required<string>();

  protected readonly lines = computed(() => highlight(this.code()));
}
