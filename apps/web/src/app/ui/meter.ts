import { Component, input } from '@angular/core';

/** One coloured part of a meter, as a share of 100. */
export interface MeterSegment {
  readonly percentage: number;
  readonly color: string;
  readonly label?: string;
}

/**
 * A horizontal bar of coloured segments over an empty track, such as a rollout's share
 * or an A/B test's split. The large size prints each segment's label inside it.
 */
@Component({
  selector: 'app-meter',
  template: `
    @for (segment of segments(); track $index) {
      <span
        class="meter__segment"
        [style.flex-basis.%]="segment.percentage"
        [style.background-color]="segment.color"
      >
        @if (size() === 'lg' && segment.label) {
          <span class="meter__label">{{ segment.label }}</span>
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 2px;
      height: 8px;
      background-color: var(--color-line);
    }

    :host(.meter--lg) {
      gap: 4px;
      height: 40px;
    }

    .meter__segment {
      display: flex;
      flex-grow: 0;
      flex-shrink: 1;
      align-items: center;
      min-width: 0;
      overflow: hidden;
    }

    .meter__label {
      padding-left: 12px;
      font-family: var(--font-label);
      font-size: 13px;
      line-height: 16px;
      letter-spacing: var(--tracking-wide);
      text-transform: uppercase;
      white-space: nowrap;
      color: var(--color-bg);
    }
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[class.meter--lg]': "size() === 'lg'",
  },
})
export class Meter {
  readonly segments = input.required<readonly MeterSegment[]>();
  /** What the bar shows, for screen readers. */
  readonly label = input.required<string>();
  readonly size = input<'sm' | 'lg'>('sm');
}
