import { Component, input, output } from '@angular/core';

/** A pixel on/off switch. It reports a change and leaves the state to its owner. */
@Component({
  selector: 'app-toggle-switch',
  template: `
    <button
      type="button"
      role="switch"
      class="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="changed.emit(!checked())"
    >
      <span class="switch__knob"></span>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .switch {
      display: flex;
      width: 40px;
      height: 20px;
      padding: 1px;
      border: 2px solid var(--color-dim);
      background: none;
      cursor: pointer;

      &[aria-checked='true'] {
        justify-content: flex-end;
        border-color: var(--color-primary);
        background-color: var(--color-primary);

        .switch__knob {
          background-color: var(--color-bg);
        }
      }

      &:disabled {
        cursor: not-allowed;
        opacity: 0.4;
      }
    }

    .switch__knob {
      width: 14px;
      height: 14px;
      background-color: var(--color-dim);
    }
  `,
})
export class ToggleSwitch {
  readonly checked = input.required<boolean>();
  /** What the switch turns on and off, for screen readers. */
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly changed = output<boolean>();
}
