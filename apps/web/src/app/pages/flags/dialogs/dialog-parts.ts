import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto, FlagDto } from '@jdevel/switchyard-common';
import { USER_ATTRIBUTES } from '../../../flags/flag-serving';
import { Field } from '../../../ui/field';

/** A flag dialog's subtitle: which flag, and in which environment. */
@Component({
  selector: 'app-flag-context',
  template: `
    <span class="flag-context__name">{{ flag().name }}</span> · {{ flag().key }} ·
    <span [class.text-danger]="environment().production">{{
      environment().name.toLowerCase()
    }}</span>
  `,
  styles: `
    .flag-context__name {
      color: var(--color-text);
    }
  `,
})
export class FlagContext {
  readonly flag = input.required<FlagDto>();
  readonly environment = input.required<EnvironmentDto>();
}

/** A dialog footer's hint: a problem or failure in red when there is one, else the projected text. */
@Component({
  selector: 'app-dialog-hint',
  template: `
    @if (problem(); as text) {
      <span class="text-danger" role="alert">{{ text }}</span>
    } @else {
      <ng-content />
    }
  `,
})
export class DialogHint {
  readonly problem = input<string | null>(null);
}

/** Picks the user attribute a rollout or A/B test hashes, so each user keeps their answer. */
@Component({
  selector: 'app-bucket-by-field',
  imports: [Field, FormsModule],
  template: `
    <label appField="Bucket by" [hint]="hint()">
      <select class="select" [(ngModel)]="attribute">
        @for (name of attributes; track name) {
          <option [value]="name">{{ name }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    :host {
      display: block;
      max-width: 480px;
    }
  `,
})
export class BucketByField {
  readonly attribute = model.required<string>();
  readonly hint = input.required<string>();
  protected readonly attributes = USER_ATTRIBUTES;
}
