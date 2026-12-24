import { Component, computed, input } from '@angular/core';

/** Line icons on a 20×20 grid, drawn in `currentColor`. */
const ICONS = {
  close: 'M5 5L15 15M15 5L5 15',
  check: 'M4.5 10.5L8.5 14.5L15.5 6',
  search: 'M8.75 14.4A5.65 5.65 0 1 0 8.75 3.1A5.65 5.65 0 0 0 8.75 14.4ZM12.9 12.9L16.9 16.9',
  up: 'M5 12.5L10 7.5L15 12.5',
  down: 'M5 7.5L10 12.5L15 7.5',
  updown: 'M6.25 7.75L10 4L13.75 7.75M6.25 12.25L10 16L13.75 12.25',
  arrow: 'M3 10H17M12 5L17 10L12 15',
  menu: 'M3 5.5H17M3 10H17M3 14.5H17',
  trash:
    'M3.75 5.6H16.25M8.1 5.6V3.75H11.9V5.6M5.6 5.6L6.25 16.25H13.75L14.4 5.6M8.75 8.75V13.1M11.25 8.75V13.1',
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.stroke-width]="weight()"
      aria-hidden="true"
      focusable="false"
    >
      <path [attr.d]="path()" />
    </svg>
  `,
  host: { style: 'display: inline-flex; flex-shrink: 0' },
})
export class Icon {
  readonly name = input.required<IconName>();
  /** Width and height in pixels. */
  readonly size = input(16);
  /** Stroke width on the 20×20 grid. */
  readonly weight = input(1.7);
  protected readonly path = computed(() => ICONS[this.name()]);
}
