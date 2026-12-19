import { Component, computed, input } from '@angular/core';

/** Pixel icons on small grids, drawn in `currentColor` with crisp edges. */
const ICONS = {
  close: {
    box: '0 0 5 5',
    d: 'M0 0h1v1h-1zM4 0h1v1h-1zM1 1h1v1h-1zM3 1h1v1h-1zM2 2h1v1h-1zM1 3h1v1h-1zM3 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1z',
  },
  check: {
    box: '0 0 5 4',
    d: 'M4 0h1v1h-1zM3 1h1v1h-1zM0 1h1v1h-1zM1 2h1v1h-1zM2 2h1v1h-1zM1 3h1v1h-1z',
  },
  search: {
    box: '0 0 7 7',
    d: 'M1 0h3v1h-3zM0 1h1v3h-1zM4 1h1v3h-1zM1 4h3v1h-3zM4 4h1v1h-1zM5 5h1v1h-1zM6 6h1v1h-1z',
  },
  up: { box: '0 0 5 3', d: 'M2 0h1v1h-1zM1 1h3v1h-3zM0 2h5v1h-5z' },
  down: { box: '0 0 5 3', d: 'M0 0h5v1h-5zM1 1h3v1h-3zM2 2h1v1h-1z' },
  trash: {
    box: '0 0 7 7',
    d: 'M2 0h3v1h-3zM0 1h7v1h-7zM1 2h1v5h-1zM3 2h1v4h-1zM5 2h1v5h-1zM2 6h3v1h-3z',
  },
} as const;

export type PixelIconName = keyof typeof ICONS;

@Component({
  selector: 'app-pixel-icon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.viewBox]="icon().box"
      shape-rendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path fill="currentColor" [attr.d]="icon().d" />
    </svg>
  `,
  host: { style: 'display: inline-flex; flex-shrink: 0' },
})
export class PixelIcon {
  readonly name = input.required<PixelIconName>();
  readonly size = input(10);
  protected readonly icon = computed(() => ICONS[this.name()]);
}
