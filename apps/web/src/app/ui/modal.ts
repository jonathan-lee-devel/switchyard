import {
  Component,
  DOCUMENT,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icon } from './icon';

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

let nextId = 0;

/**
 * A modal dialog over a dimmed page, laid out as a form: a header with the heading and
 * a close button, the projected body, and a footer with a hint and actions. Put
 * `modalSubtitle`, `modalHint` and `modalActions` on content for those slots; a submit
 * button among the actions submits the form. Escape, the scrim and the close button
 * dismiss it. Focus moves in on open, stays inside, and goes back on close.
 */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  template: `
    <div class="modal__scrim" aria-hidden="true" (click)="dismissed.emit()"></div>
    <form
      #panel
      class="modal"
      role="dialog"
      aria-modal="true"
      novalidate
      [attr.aria-labelledby]="headingId"
      [class.modal--danger]="tone() === 'danger'"
      [style.max-width.px]="width()"
      (submit)="submit($event)"
      (keydown)="keepFocusInside($event)"
    >
      <header class="modal__header">
        <div class="modal__titles">
          <h2 class="modal__title" [id]="headingId">{{ heading() }}</h2>
          <div class="modal__subtitle"><ng-content select="[modalSubtitle]" /></div>
        </div>
        <button
          type="button"
          class="icon-btn modal__close"
          aria-label="Close"
          (click)="dismissed.emit()"
        >
          <app-icon name="close" [size]="20" [weight]="1.6" />
        </button>
      </header>
      <div class="modal__body"><ng-content /></div>
      <footer class="modal__footer">
        <div class="modal__hint" aria-live="polite"><ng-content select="[modalHint]" /></div>
        <div class="modal__actions"><ng-content select="[modalActions]" /></div>
      </footer>
    </form>
  `,
  styles: `
    :host {
      --btn-surface: var(--color-raised);

      position: fixed;
      inset: 0;
      z-index: 10;
      display: grid;
      place-items: center;
      padding: 16px;
    }

    .modal__scrim {
      position: absolute;
      inset: 0;
      background-color: var(--color-scrim);
    }

    .modal {
      position: relative;
      display: flex;
      flex-direction: column;
      width: 100%;
      // A grid item would otherwise grow to its content and spill off narrow screens.
      min-width: 0;
      max-height: calc(100dvh - 32px);
      border: 1px solid var(--color-rule-strong);
      border-radius: var(--radius-dialog);
      overflow: hidden;
      background-color: var(--color-panel);
      box-shadow: var(--shadow-panel);
    }

    .modal--danger {
      border-color: var(--color-stop-rule);

      .modal__title {
        color: var(--color-stop);
      }
    }

    .modal__header {
      display: flex;
      flex-shrink: 0;
      align-items: flex-start;
      justify-content: space-between;
      gap: 24px;
      padding: 24px 32px 20px;
      border-bottom: 1px solid var(--color-rule);
    }

    .modal__close {
      margin: -6px;
    }

    .modal__titles {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .modal__title {
      font-size: 22px;
      font-weight: 600;
      line-height: 28px;
      letter-spacing: -0.02em;
    }

    .modal__subtitle {
      font-size: 14px;
      line-height: 20px;
      overflow-wrap: anywhere;
      color: var(--color-slate);
    }

    .modal__body {
      display: flex;
      flex-direction: column;
      gap: 22px;
      overflow-y: auto;
      padding: 24px 32px;
    }

    .modal__footer {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: space-between;
      gap: 12px 16px;
      padding: 16px 32px;
      border-top: 1px solid var(--color-rule);
      background-color: var(--color-wash);
    }

    .modal__hint {
      min-width: 0;
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .modal__actions {
      display: flex;
      flex-shrink: 0;
      gap: 10px;
    }

    @media (max-width: 599px) {
      .modal__header {
        gap: 12px;
        padding: 20px 20px 16px;
      }

      .modal__body {
        gap: 20px;
        padding: 20px;
      }

      .modal__footer {
        flex-direction: column;
        align-items: stretch;
        padding-inline: 20px;
      }

      .modal__actions {
        flex-wrap: wrap;
        gap: 8px;
      }
    }
  `,
  host: { '(document:keydown.escape)': 'dismissed.emit()' },
})
export class Modal {
  readonly heading = input.required<string>();
  readonly tone = input<'default' | 'danger'>('default');
  /** Widest the panel gets, in pixels. */
  readonly width = input(640);

  readonly dismissed = output();
  readonly submitted = output();

  protected readonly headingId = `modal-heading-${nextId++}`;
  private readonly panel = viewChild.required<ElementRef<HTMLFormElement>>('panel');

  constructor() {
    const document = inject(DOCUMENT);
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    afterNextRender(() => {
      const panel = this.panel().nativeElement;
      const target =
        panel.querySelector<HTMLElement>('[autofocus]') ??
        panel.querySelector<HTMLElement>(`.modal__body :is(${FOCUSABLE})`) ??
        panel.querySelector<HTMLElement>(FOCUSABLE);
      target?.focus();
    });

    inject(DestroyRef).onDestroy(() => {
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.emit();
  }

  /** Wraps Tab from the last control to the first, and Shift+Tab the other way. */
  protected keepFocusInside(event: KeyboardEvent): void {
    if (event.key !== 'Tab') {
      return;
    }
    const focusable = [...this.panel().nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = this.panel().nativeElement.ownerDocument.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }
}
