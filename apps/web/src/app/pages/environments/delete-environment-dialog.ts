import { Component, computed, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto } from '@jdevel/switchyard-common';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/** Confirms deleting an environment, which you do by typing its key. */
@Component({
  selector: 'app-delete-environment-dialog',
  imports: [Modal, FormsModule, DialogHint],
  template: `
    <app-modal
      heading="Delete environment?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="remove()"
    >
      <p modalSubtitle>
        <span class="name">{{ environment().name }}</span> · {{ environment().key }}
        @if (environment().production) {
          · <span class="text-danger">production</span>
        }
      </p>

      <p class="consequence">
        Every flag's state in {{ environment().name }} is deleted for good, and apps connected to
        its stream stop getting updates. A new environment with this key starts over.
      </p>

      <label class="confirm">
        <span class="text-muted">
          Type <span class="confirm__key">{{ environment().key }}</span> to confirm
        </span>
        <input
          class="input confirm__input"
          autofocus
          autocomplete="off"
          spellcheck="false"
          [(ngModel)]="typed"
        />
      </label>

      <app-dialog-hint modalHint [problem]="message()">This cannot be undone.</app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--danger-solid" [disabled]="!confirmed() || saving()">
          {{ saving() ? 'Deleting…' : 'Delete environment' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .name,
    .confirm__key {
      color: var(--color-text);
    }

    .consequence {
      font-size: 15px;
      line-height: 24px;
    }

    .confirm {
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13px;
      line-height: 18px;
    }

    .confirm__input:focus {
      border-color: var(--color-danger);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 18%, transparent);
    }
  `,
})
export class DeleteEnvironmentDialog extends DialogForm {
  readonly environment = input.required<EnvironmentDto>();

  protected readonly typed = signal('');
  protected readonly confirmed = computed(() => this.typed().trim() === this.environment().key);

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.environment().key} to confirm.`,
  );

  protected remove(): void {
    void this.submitWith(() => this.store.deleteEnvironment(this.environment().key));
  }
}
