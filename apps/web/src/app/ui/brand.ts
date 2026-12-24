import { Component, input } from '@angular/core';

/** Switchyard's mark, the same drawing as favicon.svg, beside its name and "Admin · self-hosted". */
@Component({
  selector: 'app-brand',
  template: `
    <svg
      [attr.width]="size() === 'lg' ? 36 : 28"
      [attr.height]="size() === 'lg' ? 36 : 28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="28" height="28" rx="7" fill="var(--color-cobalt)" />
      <g stroke-width="2.6" stroke-linecap="round">
        <path d="M5 19.5H23" stroke="#fff" />
        <path d="M7.5 19.5C14 19.5 14 9 20.5 9H23" stroke="var(--color-coral)" />
      </g>
    </svg>
    <span class="brand__text">
      <span class="brand__name">Switchyard</span>
      <span class="brand__instance">Admin · self-hosted</span>
    </span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    svg {
      flex-shrink: 0;
    }

    .brand__text {
      display: flex;
      flex-direction: column;
    }

    .brand__name {
      font-size: 17px;
      font-weight: 700;
      line-height: 20px;
      letter-spacing: -0.02em;
    }

    .brand__instance {
      font-size: 13px;
      line-height: 16px;
      color: var(--color-slate);
    }

    :host(.brand--lg) {
      gap: 12px;

      .brand__name {
        font-size: 20px;
        line-height: 24px;
      }

      .brand__instance {
        font-size: 14px;
        line-height: 18px;
      }
    }
  `,
  host: { '[class.brand--lg]': "size() === 'lg'" },
})
export class Brand {
  readonly size = input<'md' | 'lg'>('md');
}
