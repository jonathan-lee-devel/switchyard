import { Component, computed, input } from '@angular/core';
import { highlight, highlightEnv } from '../landing/signals-section/highlight';
import { CopyButton } from './copy-button';

/** A code sample under its file's name, highlighted. */
@Component({
  selector: 'app-code-panel',
  imports: [CopyButton],
  template: `
    <figure class="code-panel">
      <figcaption class="code-panel__bar" [class.code-panel__bar--copy]="copyLabel()">
        <span class="code-panel__file">{{ file() }}</span>
        @if (copyLabel(); as label) {
          <app-copy-button [text]="code()" [label]="label" />
        }
      </figcaption>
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

    .code-panel__bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      border-bottom: 1px solid rgb(255 255 255 / 12%);
    }

    .code-panel__file {
      font-family: var(--font-code);
      font-size: 13px;
      line-height: 18px;
      color: var(--color-code-muted);
    }

    .code {
      padding: 20px 24px 22px;
    }

    @media (max-width: 767px) {
      .code-panel__bar {
        padding-block: 10px;
      }

      .code {
        padding-block: 18px 16px;
      }
    }

    .code-panel__bar--copy {
      padding: 8px 16px 8px 24px;
    }
  `,
})
export class CodePanel {
  /** The file the sample would live in, shown in the panel's bar. */
  readonly file = input.required<string>();
  readonly code = input.required<string>();
  /** What the sample is written in: TypeScript, or an .env file. */
  readonly language = input<'ts' | 'env'>('ts');
  /** Adds a copy button, which says this to screen readers: "Copy the .env file". */
  readonly copyLabel = input<string>();

  protected readonly lines = computed(() =>
    this.language() === 'env' ? highlightEnv(this.code()) : highlight(this.code()),
  );
}
