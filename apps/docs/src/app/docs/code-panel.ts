import { Component, computed, input } from '@angular/core';
import { highlight } from '../landing/signals-section/highlight';

/** A code sample in the landing page's panel style: window lights, file name, highlighting. */
@Component({
  selector: 'app-code-panel',
  template: `
    <figure class="code-panel">
      <figcaption class="code-panel__bar">
        <span class="code-panel__lights" aria-hidden="true">
          <span class="text-danger pixel-dot"></span>
          <span class="text-accent pixel-dot"></span>
          <span class="text-primary pixel-dot"></span>
        </span>
        <span class="code-panel__file">{{ file() }}</span>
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
      background-color: var(--color-surface);
      border: 2px solid var(--color-line);
    }

    .code-panel__bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      border-bottom: 2px solid var(--color-line);
    }

    .code-panel__lights {
      display: flex;
      gap: 6px;

      .pixel-dot {
        width: 10px;
        height: 10px;
      }
    }

    .code-panel__file {
      font-size: 13px;
      line-height: 18px;
      color: var(--color-muted);
    }

    .code {
      margin: 0;
      padding: 22px 24px;
      overflow-x: auto;
      font-family: var(--font-body);
      font-size: 14px;
      font-variant-ligatures: none;
      line-height: 24px;
      color: var(--color-text);
    }

    .code__line {
      display: block;
      min-height: 1lh;
      white-space: pre;
    }

    .tok--keyword {
      color: var(--color-danger-soft);
    }

    .tok--string,
    .tok--decorator {
      color: var(--color-accent);
    }

    .tok--call {
      color: var(--color-primary);
    }

    .tok--comment {
      color: var(--color-muted);
    }

    @media (max-width: 767px) {
      .code-panel__bar {
        padding: 10px 14px;
      }

      .code {
        padding: 16px 14px;
        font-size: 12px;
        line-height: 20px;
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
