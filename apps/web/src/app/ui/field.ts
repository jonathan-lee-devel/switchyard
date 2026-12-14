import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, inject, input } from '@angular/core';

/**
 * A form field: a small-caps label, an optional note on the right such as `optional`,
 * the projected control and an optional hint. On a `<label>` it names the control
 * inside; on a `<fieldset>` the label becomes the legend for a group of controls.
 */
@Component({
  selector: 'label[appField], fieldset[appField]',
  template: `
    <ng-template #head>
      <span class="field__label">{{ appField() }}</span>
      @if (meta()) {
        <span class="field__meta">{{ meta() }}</span>
      }
    </ng-template>
    @if (isGroup) {
      <legend class="field__head"><ng-container [ngTemplateOutlet]="head" /></legend>
    } @else {
      <span class="field__head"><ng-container [ngTemplateOutlet]="head" /></span>
    }
    <ng-content />
    @if (hint()) {
      <span class="field__hint">{{ hint() }}</span>
    }
  `,
  imports: [NgTemplateOutlet],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }

    .field__head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      padding: 0;
    }

    .field__label {
      font-family: var(--font-label);
      font-size: 12px;
      line-height: 16px;
      letter-spacing: var(--tracking-wider);
      text-transform: uppercase;
      color: var(--color-muted);
    }

    .field__meta,
    .field__hint {
      font-size: 12px;
      line-height: 16px;
      color: var(--color-muted);
    }

    .field__hint {
      font-size: 13px;
      line-height: 18px;
    }
  `,
  host: { class: 'field' },
})
export class Field {
  /** The field's label. */
  readonly appField = input.required<string>();
  readonly meta = input<string>();
  readonly hint = input<string>();

  protected readonly isGroup =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.tagName === 'FIELDSET';
}
