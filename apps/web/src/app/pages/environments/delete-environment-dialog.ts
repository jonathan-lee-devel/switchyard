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
        <span class="dialog-subject">{{ environment().name }}</span> ·
        <span class="dialog-code">{{ environment().key }}</span>
        @if (environment().production) {
          · <span class="dialog-subject text-stop">production</span>
        }
      </p>

      <p class="dialog-consequence">
        Every flag's state in {{ environment().name }} is deleted for good, and apps connected to
        its stream stop getting updates. A new environment with this key starts over.
      </p>

      <label class="dialog-confirm">
        <span>
          Type <span class="dialog-code dialog-confirm__match">{{ environment().key }}</span> to
          confirm
        </span>
        <input
          class="input input--code"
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
