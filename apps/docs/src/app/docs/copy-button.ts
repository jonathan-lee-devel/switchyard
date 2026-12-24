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
      @if (copied()) {
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M3 7.5L6 10.5L11 4" />
        </svg>
      }
      {{ copied() ? 'Copied' : 'Copy' }}
    </button>
    <span class="visually-hidden" role="status">{{ copied() ? 'Copied' : '' }}</span>
  `,
  styles: `
    :host {
      flex-shrink: 0;
    }

    /* Wide enough for "Copied" with its tick, so text beside the button doesn't re-wrap. */
    .copy {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 92px;
      padding: 6px 0;
      border: 1px solid rgb(255 255 255 / 24%);
      border-radius: var(--radius-control);
      background: none;
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;
      cursor: pointer;
      transition: border-color 120ms;

      &:hover {
        border-color: var(--color-slate);
      }
    }

    .copy--copied,
    .copy--copied:hover {
      border-color: var(--color-go);
      background-color: var(--color-go-soft);
      color: var(--color-go);
    }

    svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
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
