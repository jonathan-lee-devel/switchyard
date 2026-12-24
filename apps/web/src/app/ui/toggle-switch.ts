import { Component, input, output } from '@angular/core';

/** An on/off switch. It reports a change and leaves the state to its owner. */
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
    // The size comes from custom properties, so a row can make its switch easier to tap.
    :host {
      display: inline-flex;
    }

    .switch {
      width: var(--switch-width, 40px);
      height: var(--switch-height, 24px);
      padding: 3px;
      border: none;
      border-radius: 999px;
      background-color: var(--color-rule-strong);
      cursor: pointer;
      transition: background-color 120ms;

      &[aria-checked='true'] {
        background-color: var(--color-go-fill);

        .switch__knob {
          transform: translateX(calc(var(--switch-width, 40px) - var(--switch-height, 24px)));
        }
      }

      &:disabled {
        cursor: not-allowed;
      }
    }

    .switch__knob {
      display: block;
      height: 100%;
      aspect-ratio: 1;
      border-radius: 50%;
      background-color: #fff;
      transition: transform 120ms;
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
