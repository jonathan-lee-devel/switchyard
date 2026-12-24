import { Component } from '@angular/core';

/** Switchyard's mark: a siding leaving the main track. The same drawing as favicon.svg. */
@Component({
  selector: 'app-brand-mark',
  template: `
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" focusable="false">
      <rect width="28" height="28" rx="7" fill="var(--color-cobalt)" />
      <g stroke-width="2.6" stroke-linecap="round">
        <path d="M5 19.5H23" stroke="#fff" />
        <path d="M7.5 19.5C14 19.5 14 9 20.5 9H23" stroke="var(--color-coral)" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class BrandMark {}
