import { Component, input, model } from '@angular/core';
import type { EnvironmentDto } from '@jdevel/switchyard-common';

/**
 * Picks an environment, as segmented radio buttons: the one the flags list shows, or
 * whose SDK keys are listed. Production environments are marked in red, since changes
 * there reach real users. `counts` adds a number to each, such as its keys, and a zero
 * shows in amber.
 */
@Component({
  selector: 'app-environment-switcher',
  template: `
    @for (env of environments(); track env.key) {
      <label
        class="segment"
        [class.segment--selected]="env.key === selected()"
        [class.segment--production]="env.production"
      >
        <input
          type="radio"
          [name]="name()"
          [value]="env.key"
          [checked]="env.key === selected()"
          (change)="selected.set(env.key)"
        />
        <span class="segment__marker" aria-hidden="true"></span>
        {{ env.name }}
        @if (counts(); as counted) {
          @let count = counted[env.key] ?? 0;
          <span class="segment__count" [class.segment__count--none]="count === 0">
            {{ count }}<span class="visually-hidden"> {{ countNoun() }}</span>
          </span>
        }
      </label>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      border: 2px solid var(--color-line);
    }

    .segment {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      font-family: var(--font-label);
      font-size: 14px;
      line-height: 16px;
      letter-spacing: var(--tracking-wide);
      text-transform: uppercase;
      color: var(--color-muted);
      cursor: pointer;

      & + & {
        border-left: 2px solid var(--color-line);
      }

      &:hover {
        color: var(--color-text);
      }

      &:has(:focus-visible) {
        outline: 2px solid var(--color-accent);
        outline-offset: 2px;
      }

      input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
    }

    .segment__count {
      color: var(--color-placeholder);
    }

    .segment__count--none {
      color: var(--color-accent);
    }

    .segment__marker {
      width: 8px;
      height: 8px;
      border: 2px solid var(--color-dim);
    }

    .segment--selected {
      --segment-color: var(--color-primary);

      background-color: var(--color-surface);
      box-shadow: inset 0 -3px 0 var(--segment-color);
      color: var(--color-text);

      .segment__marker {
        border: none;
        background-color: var(--segment-color);
      }
    }

    .segment--production {
      --segment-color: var(--color-danger);
    }
  `,
  host: { role: 'radiogroup', 'aria-label': 'Environment' },
})
export class EnvironmentSwitcher {
  readonly environments = input.required<readonly EnvironmentDto[]>();
  /** The key of the selected environment. */
  readonly selected = model.required<string>();
  /** The radio group's name, unique on the page. */
  readonly name = input('environment');
  /** A number to show beside each environment, by key, or null for none. */
  readonly counts = input<Readonly<Record<string, number>> | null>(null);
  /** What the counts count, for screen readers: "Staging 2 keys". */
  readonly countNoun = input('');
}
