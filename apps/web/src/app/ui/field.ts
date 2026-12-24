import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, inject, input } from '@angular/core';

/**
 * A form field: a label, an optional note on the right such as `optional`,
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
      gap: 6px;
      min-width: 0;
    }

    .field__head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      padding: 0;
      line-height: 20px;
    }

    // A fieldset's legend sits outside its flex layout, so the gap doesn't reach it.
    legend.field__head {
      margin-bottom: 6px;
    }

    .field__label {
      font-size: 14px;
      font-weight: 600;
    }

    .field__meta {
      font-size: 13px;
      color: var(--color-slate);
    }

    .field__hint {
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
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
