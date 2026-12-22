import { Component, DOCUMENT, DestroyRef, inject, input, signal } from '@angular/core';

/** How long "Copied" shows once the text is on the clipboard. */
const COPIED_MS = 2000;

/** Copies its text to the clipboard, and says so for a moment. */
@Component({
  selector: 'app-copy-button',
  template: `
    <button
      type="button"
      class="copy"
      [class.copy--copied]="copied()"
      [attr.aria-label]="label()"
      (click)="copy()"
    >
      {{ copied() ? 'COPIED' : 'COPY' }}
    </button>
    <span class="visually-hidden" role="status">{{ copied() ? 'Copied' : '' }}</span>
  `,
  styles: `
    :host {
      flex-shrink: 0;
    }

    .copy {
      display: block;
      padding: 6px 10px;
      border: 2px solid var(--color-line);
      background: none;
      font-family: var(--font-label);
      font-size: 12px;
      letter-spacing: var(--tracking-wider);
      line-height: 16px;
      color: var(--color-muted);
      cursor: pointer;
      transition: border-color 120ms;

      &:hover {
        border-color: var(--color-muted);
        color: var(--color-text);
      }
    }

    .copy--copied,
    .copy--copied:hover {
      border-color: var(--color-primary);
      color: var(--color-primary);
    }

    /* Room for "COPIED", so text beside the button doesn't re-wrap when it shows. */
    @media (max-width: 767px) {
      .copy {
        min-width: 82px;
      }
    }
  `,
})
export class CopyButton {
  /** What goes on the clipboard. */
  readonly text = input.required<string>();
  /** What the button does, for screen readers: "Copy the install command". */
  readonly label = input.required<string>();

  protected readonly copied = signal(false);
  private readonly document = inject(DOCUMENT);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  protected async copy(): Promise<void> {
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(this.text());
    } catch {
      // Without clipboard access, the text is on the page to copy by hand.
      return;
    }
    this.copied.set(true);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), COPIED_MS);
  }
}
