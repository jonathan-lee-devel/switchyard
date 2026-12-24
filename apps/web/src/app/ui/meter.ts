import { Component, input } from '@angular/core';

/** One coloured part of a meter, as a share of 100. */
export interface MeterSegment {
  readonly percentage: number;
  readonly color: string;
  /** Printed inside the segment at the large size, in `labelColor`. */
  readonly label?: string;
  readonly labelColor?: string;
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
          <span class="meter__label" [style.color]="segment.labelColor">{{ segment.label }}</span>
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 2px;
      height: 6px;
      border-radius: 3px;
      overflow: hidden;
      background-color: var(--color-rule);
    }

    :host(.meter--lg) {
      gap: 3px;
      height: 36px;
      border-radius: 0;
      background: none;

      .meter__segment {
        border-radius: 4px;
      }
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
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;
      white-space: nowrap;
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
