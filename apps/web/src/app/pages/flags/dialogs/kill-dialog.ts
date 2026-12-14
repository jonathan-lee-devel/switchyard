import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { offValue } from '@switchyard/common';
import {
  STRATEGY_LABELS,
  describeServing,
  formatValue,
  rolloutProgress,
} from '../../../flags/flag-serving';
import { Modal } from '../../../ui/modal';
import { FlagEditDialog } from './dialog-form';
import { DialogHint, FlagContext } from './dialog-parts';

/** Confirms pulling a flag's kill switch, which you do by typing its key. */
@Component({
  selector: 'app-kill-dialog',
  imports: [Modal, FormsModule, FlagContext, DialogHint],
  template: `
    <app-modal
      heading="Kill flag?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="kill()"
    >
      <app-flag-context modalSubtitle [flag]="flag()" [environment]="environment()" />

      <p class="consequence">
        Every connected app gets <span class="text-danger">{{ off() }}</span> within a second.
        {{ resumeNote() }}
      </p>

      <div class="compare">
        <div class="compare__side">
          <span class="dialog-section__label">Now</span>
          <span class="text-accent">{{ current().sentence }}</span>
        </div>
        <span class="compare__arrow" aria-hidden="true">→</span>
        <div class="compare__side compare__side--after">
          <span class="dialog-section__label">After</span>
          <span class="text-danger">{{ off() }} for everyone</span>
        </div>
      </div>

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

      <app-dialog-hint modalHint [problem]="message()">Undo with Restore.</app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--danger-solid" [disabled]="!confirmed() || saving()">
          {{ saving() ? 'Killing…' : 'Kill flag' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .consequence {
      font-size: 15px;
      line-height: 24px;
    }

    .compare {
      display: flex;
      align-items: stretch;
      border: 2px solid var(--color-line);
      font-size: 14px;
      line-height: 20px;
    }

    .compare__side {
      display: flex;
      flex: 1 1 0;
      flex-direction: column;
      gap: 6px;
      padding: 14px;
    }

    .compare__side--after {
      background-color: color-mix(in srgb, var(--color-danger) 8%, transparent);
    }

    .compare__arrow {
      align-self: center;
      padding-inline: 4px;
      color: var(--color-muted);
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
export class KillDialog extends FlagEditDialog {
  protected readonly typed = signal('');
  protected readonly confirmed = computed(() => this.typed().trim() === this.flag().key);

  protected readonly off = computed(() => formatValue(offValue(this.flag())));
  protected readonly current = computed(() =>
    describeServing(this.flag(), this.state(), this.now()),
  );

  protected readonly resumeNote = computed(() => {
    const strategy = this.state().strategy;
    if (strategy.kind === 'rollout') {
      const { percentage } = rolloutProgress(strategy, this.now());
      return `The rollout holds at ${percentage}% and picks up where it left off when you restore the flag.`;
    }
    return strategy.kind === 'everyone'
      ? 'Restoring the flag puts it back as it was.'
      : `Restoring the flag puts the ${STRATEGY_LABELS[strategy.kind].toLowerCase()} back as it was.`;
  });

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.flag().key} to confirm.`,
  );

  protected kill(): void {
    void this.save({ killed: true });
  }
}
