import { Component, computed, input } from '@angular/core';
import { CopyButton } from './copy-button';

/** Shell commands to run, one per line, with a button that copies them. */
@Component({
  selector: 'app-terminal',
  imports: [CopyButton],
  template: `
    <div class="terminal">
      <code class="terminal__command">
        @for (line of lines(); track $index) {
          <span class="terminal__line">
            @if (line.prompt) {
              <span class="terminal__prompt">$ </span>
            }
            <span>{{ line.text }}</span>
          </span>
        }
      </code>
      <app-copy-button [text]="command()" [label]="label()" />
    </div>
  `,
  styles: `
    .terminal {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px 14px 24px;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-card);
      background-color: var(--color-panel);
    }

    .terminal__command {
      min-width: 0;
      overflow-x: auto;
      font-size: 15px;
      line-height: 22px;
    }

    .terminal__line {
      display: block;
      white-space: pre;
    }

    .terminal__prompt {
      color: var(--color-link);
    }

    /* The command wraps rather than widen the page. */
    @media (max-width: 767px) {
      .terminal {
        padding-left: 16px;
      }

      .terminal__command {
        font-size: 14px;
      }

      .terminal__line {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
    }
  `,
})
export class Terminal {
  readonly command = input.required<string>();
  /** What the copy button does, for screen readers: "Copy the install command". */
  readonly label = input.required<string>();

  /** The command's lines. One that continues the line before it, after a backslash, has no prompt. */
  protected readonly lines = computed(() =>
    this.command()
      .split('\n')
      .map((text, i, all) => ({ text, prompt: !all[i - 1]?.endsWith('\\') })),
  );
}
