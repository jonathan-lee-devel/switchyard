import { Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto, FlagDto } from '@jdevel/switchyard-common';
import { UserAttributesStore } from '../../../user-attributes/user-attributes-store';

/** An environment's name inside a dialog's subtitle, in red when it is production. */
@Component({
  selector: 'app-environment-name',
  template: `{{ environment().name.toLowerCase() }}`,
  host: {
    '[class.text-stop]': 'environment().production',
    '[style.font-weight]': 'environment().production ? 600 : null',
  },
})
export class EnvironmentName {
  readonly environment = input.required<EnvironmentDto>();
}

/** A flag dialog's subtitle: which flag, and in which environment. */
@Component({
  selector: 'app-flag-context',
  template: `
    <span class="dialog-subject">{{ flag().name }}</span> ·
    <span class="dialog-code">{{ flag().key }}</span> ·
    <app-environment-name [environment]="environment()" />
  `,
  imports: [EnvironmentName],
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
      <span class="text-stop" role="alert">{{ text }}</span>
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
  imports: [FormsModule],
  template: `
    <label class="bucket">
      <span class="bucket__text">
        <span class="dialog-section__label text-ink">Bucket by</span>
        <span>{{ hint() }}</span>
      </span>
      <select class="select input--code bucket__select" [(ngModel)]="attribute">
        @for (name of names(); track name) {
          <option [value]="name">{{ name }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    .bucket {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px 24px;
    }

    .bucket__text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .bucket__select {
      flex: 0 0 180px;
      width: 180px;
    }

    @media (max-width: 599px) {
      .bucket {
        flex-direction: column;
        align-items: stretch;
      }

      .bucket__select {
        flex-basis: auto;
        width: 100%;
      }
    }
  `,
})
export class BucketByField {
  readonly attribute = model.required<string>();
  readonly hint = input.required<string>();

  private readonly store = inject(UserAttributesStore);

  /** The project's attributes. The one in use is there even before they load. */
  protected readonly names = computed(() => {
    const names = this.store.names();
    return names.includes(this.attribute()) ? names : [this.attribute(), ...names];
  });

  constructor() {
    this.store.reload();
  }
}
