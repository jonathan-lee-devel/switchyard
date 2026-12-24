import { Component, input, model } from '@angular/core';
import type { EnvironmentDto } from '@jdevel/switchyard-common';

/**
 * Picks an environment, as segmented radio buttons: the one the flags list shows, or
 * whose SDK keys are listed. Production environments have a red dot, since changes
 * there reach real users. `counts` adds a number to each, such as its keys, and a zero
 * shows in yellow.
 */
@Component({
  selector: 'app-environment-switcher',
  template: `
    @for (env of environments(); track env.key) {
      <label class="segment" [class.segment--selected]="env.key === selected()">
        <input
          type="radio"
          [name]="name()"
          [value]="env.key"
          [checked]="env.key === selected()"
          (change)="selected.set(env.key)"
        />
        @if (env.production) {
          <span class="status-dot segment__marker" aria-hidden="true"></span>
        }
        <span class="segment__name" [attr.data-name]="env.name">{{ env.name }}</span>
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
      gap: 2px;
      padding: 3px;
      border-radius: var(--radius-box);
      background-color: var(--color-panel);
    }

    .segment {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: var(--radius-control);
      font-size: 14px;
      font-weight: 500;
      line-height: 20px;
      white-space: nowrap;
      color: var(--color-slate);
      cursor: pointer;

      &:hover {
        color: var(--color-ink);
      }

      &:has(:focus-visible) {
        outline: 2px solid var(--color-link);
        outline-offset: 1px;
      }

      input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
    }

    .segment--selected {
      background-color: var(--color-raised);
      box-shadow: 0 1px 3px rgb(0 0 0 / 30%);
      color: var(--color-ink);

      .segment__name {
        font-weight: 600;
      }
    }

    // Keeps room for the bold name, so selecting a segment moves nothing.
    .segment__name {
      display: inline-grid;

      &::after {
        content: attr(data-name);
        height: 0;
        overflow: hidden;
        font-weight: 600;
        visibility: hidden;
      }
    }

    .segment__marker {
      color: var(--color-stop);
    }

    .segment__count {
      font-family: var(--font-code);
      font-size: 13px;
      color: var(--color-slate);
    }

    .segment__count--none {
      color: var(--color-caution);
    }

    // Full width on phones, and in pairs when there are too many for one row.
    @media (max-width: 599px) {
      :host {
        display: flex;
        flex-wrap: wrap;
        width: 100%;
      }

      :host(.switcher--many) {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .segment {
        flex: 1 1 auto;
        padding: 8px 10px;
      }
    }
  `,
  host: {
    role: 'radiogroup',
    'aria-label': 'Environment',
    '[class.switcher--many]': 'environments().length > 3',
  },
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
