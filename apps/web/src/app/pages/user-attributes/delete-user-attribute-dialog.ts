import { Component, inject, input, signal } from '@angular/core';
import type { UserAttributeDto } from '@jdevel/switchyard-common';
import { STRATEGY_LABELS } from '../../flags/flag-serving';
import { type AttributeUser, flagCount } from '../../user-attributes/attribute-usage';
import { UserAttributesStore } from '../../user-attributes/user-attributes-store';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/**
 * Confirms deleting a user attribute, or, while flags use it, lists the ones to take it out
 * of first. The API refuses then too.
 */
@Component({
  selector: 'app-delete-user-attribute-dialog',
  imports: [Modal, DialogHint],
  template: `
    @if (users().length > 0) {
      <app-modal heading="Can't delete this yet" [width]="560" (dismissed)="closed.emit()">
        <p modalSubtitle>
          <span class="dialog-code text-ink">{{ attribute().name }}</span> · used by
          {{ flagCount(users().length) }}
        </p>

        <p class="dialog-consequence">
          Flags can only use attributes this project lists, and these still use
          <span class="dialog-code">{{ attribute().name }}</span>. Take it out of them first.
        </p>

        <ul class="users">
          @for (user of users(); track user.flag.key) {
            <li class="user">
              <span class="user__flag">
                <span class="user__name">{{ user.flag.name }}</span>
                <span class="user__key">{{ user.flag.key }}</span>
              </span>
              <span class="user__uses">
                @for (use of user.uses; track use.kind) {
                  <span>
                    {{ labels[use.kind] }} in
                    @for (env of use.environments; track env.key; let last = $last) {
                      <span [class.user__production]="env.production">{{
                        env.name.toLowerCase()
                      }}</span>{{
                        last ? '' : $index === use.environments.length - 2 ? ' and ' : ', '
                      }}
                    }
                  </span>
                }
              </span>
            </li>
          }
        </ul>

        <span modalHint>Nothing has changed.</span>
        <button modalActions type="button" class="btn" (click)="closed.emit()">Close</button>
      </app-modal>
    } @else {
      <app-modal
        heading="Delete attribute?"
        tone="danger"
        [width]="560"
        (dismissed)="closed.emit()"
        (submitted)="remove()"
      >
        <p modalSubtitle>
          <span class="dialog-code text-ink">{{ attribute().name }}</span> · no flags use it
        </p>

        <p class="dialog-consequence">
          New rules can't target it any more. Your app can keep sending it, and nothing it serves
          today changes.
        </p>

        <app-dialog-hint modalHint [problem]="message()"
          >You can add it again later.</app-dialog-hint
        >
        <ng-container modalActions>
          <button type="button" class="btn" autofocus (click)="closed.emit()">Cancel</button>
          <button type="submit" class="btn btn--danger-solid" [disabled]="saving()">
            {{ saving() ? 'Deleting…' : 'Delete attribute' }}
          </button>
        </ng-container>
      </app-modal>
    }
  `,
  styles: `
    .users {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .user {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
      padding: 14px 16px;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-box);
      background-color: var(--color-wash);
    }

    .user__flag,
    .user__uses {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .user__name {
      font-size: 15px;
      font-weight: 600;
      line-height: 20px;
    }

    .user__key {
      font-family: var(--font-code);
      font-size: 13px;
      line-height: 18px;
      color: var(--color-slate);
    }

    .user__uses {
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .user__production {
      font-weight: 600;
      color: var(--color-stop);
    }
  `,
})
export class DeleteUserAttributeDialog extends DialogForm {
  readonly attribute = input.required<UserAttributeDto>();
  /** The flags that use the attribute, which has to be none before it can go. */
  readonly users = input.required<readonly AttributeUser[]>();

  private readonly attributes = inject(UserAttributesStore);

  protected readonly labels = STRATEGY_LABELS;
  protected readonly flagCount = flagCount;
  protected readonly problem = signal<string | null>(null).asReadonly();

  protected remove(): void {
    void this.submitWith(() => this.attributes.remove(this.attribute().name));
  }
}
