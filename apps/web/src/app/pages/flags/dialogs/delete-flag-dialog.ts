import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Modal } from '../../../ui/modal';
import { FlagEditDialog } from './dialog-form';
import { DialogHint, FlagContext } from './dialog-parts';

/**
 * Confirms taking a flag out of one environment, which you do by typing its key. Out of
 * its last environment, the flag is deleted.
 */
@Component({
  selector: 'app-delete-flag-dialog',
  imports: [Modal, FormsModule, FlagContext, DialogHint],
  template: `
    <app-modal
      heading="Delete flag?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="remove()"
    >
      <app-flag-context modalSubtitle [flag]="flag()" [environment]="environment()" />

      <p class="consequence">
        Apps connected to {{ environment().name }} lose
        <span class="text-danger">{{ flag().key }}</span> within a second and fall back to the
        default in their code.
        @if (elsewhere().length > 0) {
          {{ elsewhere().join(', ') }} {{ elsewhere().length === 1 ? 'keeps' : 'keep' }} it.
        } @else {
          It is in no other environment, so the flag is deleted for good.
        }
      </p>

      <label class="confirm">
        <span class="text-muted">
          Type <span class="confirm__key">{{ flag().key }}</span> to confirm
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
          {{ saving() ? 'Deleting…' : 'Delete flag' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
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

    .confirm__key {
      color: var(--color-text);
    }

    .confirm__input:focus {
      border-color: var(--color-danger);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 18%, transparent);
    }
  `,
})
export class DeleteFlagDialog extends FlagEditDialog {
  protected readonly typed = signal('');
  protected readonly confirmed = computed(() => this.typed().trim() === this.flag().key);

  /** Names of the other environments the flag is in, which keep it. */
  protected readonly elsewhere = computed(() => {
    const flag = this.flag();
    const current = this.environment().key;
    return this.store
      .environments()
      .filter((env) => env.key !== current && env.key in flag.environments)
      .map((env) => env.name);
  });

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.flag().key} to confirm.`,
  );

  protected remove(): void {
    void this.submitWith(() => this.store.removeFlag(this.flag().key, this.environment().key));
  }
}
