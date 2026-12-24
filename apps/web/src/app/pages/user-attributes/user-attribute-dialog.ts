import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  USER_ATTRIBUTE_NAME_MAX_LENGTH,
  USER_ATTRIBUTE_NAME_PATTERN,
  type UserAttributeDto,
} from '@jdevel/switchyard-common';
import { flagCount } from '../../user-attributes/attribute-usage';
import { UserAttributesStore } from '../../user-attributes/user-attributes-store';
import { ChipsInput, withValue } from '../../ui/chips-input';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/**
 * Creates a user attribute, or edits `attribute` when given one. The name is permanent, as
 * flags and the app both refer to the attribute by it.
 */
@Component({
  selector: 'app-user-attribute-dialog',
  imports: [Modal, Field, FormsModule, ChipsInput, DialogHint],
  template: `
    @let editing = attribute();
    <app-modal
      [heading]="editing ? 'Edit attribute' : 'New attribute'"
      (dismissed)="closed.emit()"
      (submitted)="save()"
    >
      <p modalSubtitle>
        @if (editing) {
          <span class="dialog-code text-ink">{{ editing.name }}</span> · {{ usedBy() }}
        } @else {
          Something your app knows about its users, such as a JWT claim or profile field.
        }
      </p>

      @if (editing) {
        <label
          appField="Name"
          meta="can't change"
          hint="Flags and your app both refer to it by this name."
        >
          <input class="input input--code name--locked" readonly [value]="editing.name" />
        </label>
      } @else {
        <label
          appField="Name"
          meta="permanent"
          hint="Exactly as your app passes it to identify(), capitals included."
        >
          <input
            class="input input--code"
            autofocus
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="plan"
            [maxLength]="nameMaxLength"
            [(ngModel)]="name"
            [attr.aria-invalid]="attempted() && !!nameProblem()"
          />
        </label>
      }

      <label appField="Description" meta="optional">
        <input
          class="input"
          autocomplete="off"
          maxlength="200"
          placeholder="Billing plan, from the plan claim"
          [attr.autofocus]="editing ? '' : null"
          [(ngModel)]="description"
        />
      </label>

      <fieldset
        appField="Known values"
        meta="optional"
        [hint]="
          editing
            ? 'Suggested when you write a rule. Rules already saved keep their values.'
            : 'Suggested when you write a rule. Leave empty for things like emails and IDs.'
        "
      >
        <app-chips-input label="Known values" [(values)]="values" [(draft)]="draft" />
      </fieldset>

      <app-dialog-hint modalHint [problem]="message()">
        <span class="dialog-key">esc</span> to cancel
      </app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--primary" [disabled]="saving()">
          @if (editing) {
            {{ saving() ? 'Saving…' : 'Save' }}
          } @else {
            {{ saving() ? 'Creating…' : 'Create attribute' }}
          }
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .name--locked {
      border-color: var(--color-rule);
      background-color: var(--color-wash);
      color: var(--color-slate);
    }
  `,
})
export class UserAttributeDialog extends DialogForm {
  /** The attribute to edit, or null to create one. */
  readonly attribute = input<UserAttributeDto | null>(null);
  /** How many flags use the attribute being edited. */
  readonly flagsUsing = input(0);

  private readonly attributes = inject(UserAttributesStore);

  protected readonly nameMaxLength = USER_ATTRIBUTE_NAME_MAX_LENGTH;
  protected readonly name = signal('');
  protected readonly description = linkedSignal(() => this.attribute()?.description ?? '');
  protected readonly values = linkedSignal((): readonly string[] => this.attribute()?.values ?? []);
  protected readonly draft = signal('');

  protected readonly usedBy = computed(() =>
    this.flagsUsing() ? `used by ${flagCount(this.flagsUsing())}` : 'no flags use it',
  );

  protected readonly nameProblem = computed(() => {
    const name = this.name().trim();
    if (!name) {
      return 'Give the attribute a name.';
    }
    if (!USER_ATTRIBUTE_NAME_PATTERN.test(name)) {
      return 'A name needs at least one letter or digit.';
    }
    return this.attributes.names().includes(name)
      ? `The project already has an attribute named "${name}".`
      : null;
  });

  protected readonly problem = computed(() => (this.attribute() ? null : this.nameProblem()));

  protected save(): void {
    void this.submitWith(() => {
      const body = {
        description: this.description().trim(),
        // A value still being typed counts.
        values: withValue(this.values(), this.draft()),
      };
      const editing = this.attribute();
      return editing
        ? this.attributes.update(editing.name, body)
        : this.attributes.create({ name: this.name().trim(), ...body });
    });
  }
}
