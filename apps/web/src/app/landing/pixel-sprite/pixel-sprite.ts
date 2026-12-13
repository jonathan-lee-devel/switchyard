import { Component, computed, input } from '@angular/core';
import { SPRITES, type SpriteName, spriteGeometry } from './sprites';

/** Renders a pixel-art sprite as crisp SVG, filled with the current text color. */
@Component({
  selector: 'app-pixel-sprite',
  template: `
    <svg
      [attr.width]="geometry().width"
      [attr.height]="geometry().height"
      [attr.viewBox]="'0 0 ' + geometry().width + ' ' + geometry().height"
      shape-rendering="crispEdges"
      focusable="false"
    >
      <path fill="currentColor" [attr.d]="geometry().path" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      line-height: 0;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class PixelSprite {
  readonly name = input.required<SpriteName>();
  /** Size of one pixel, in CSS pixels. */
  readonly pixel = input(4);

  protected readonly geometry = computed(() => spriteGeometry(SPRITES[this.name()], this.pixel()));
}
