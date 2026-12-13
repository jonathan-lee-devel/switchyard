import { Component, computed, input } from '@angular/core';

/** The Switchyard pixel alien (the logo), drawn in `currentColor` on a 27×24 grid. */
@Component({
  selector: 'app-pixel-alien',
  template: `
    <svg
      [attr.width]="width()"
      [attr.height]="height()"
      viewBox="0 0 27 24"
      shape-rendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path fill="currentColor" [attr.d]="path" />
    </svg>
  `,
  host: { style: 'display: inline-flex; flex-shrink: 0' },
})
export class PixelAlien {
  /** Rendered width in pixels; the height follows the 27:24 grid. */
  readonly width = input(22);
  protected readonly height = computed(() => Math.round((this.width() * 24) / 27));

  protected readonly path =
    'M0 0h3v3h-3zM24 0h3v3h-3zM3 3h3v3h-3zM21 3h3v3h-3zM6 6h15v3h-15zM3 9h6v3h-6zM12 9h3v3h-3z' +
    'M18 9h6v3h-6zM0 12h27v3h-27zM0 15h3v3h-3zM6 15h15v3h-15zM24 15h3v3h-3zM0 18h3v3h-3z' +
    'M6 18h3v3h-3zM18 18h3v3h-3zM24 18h3v3h-3zM9 21h3v3h-3zM15 21h3v3h-3z';
}
