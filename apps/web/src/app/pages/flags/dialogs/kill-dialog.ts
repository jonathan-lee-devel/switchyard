import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { offValue, rolloutProgress } from '@jdevel/switchyard-common';
import { STRATEGY_LABELS, describeServing, formatValue } from '../../../flags/flag-serving';
import { Icon } from '../../../ui/icon';
import { Modal } from '../../../ui/modal';
import { FlagEditDialog } from './dialog-form';
import { DialogHint, FlagContext } from './dialog-parts';

/** Confirms pulling a flag's kill switch, which you do by typing its key. */
@Component({
  selector: 'app-kill-dialog',
  imports: [Modal, FormsModule, Icon, FlagContext, DialogHint],
  template: `
    <app-modal
      heading="Kill flag?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="kill()"
    >
      <app-flag-context modalSubtitle [flag]="flag()" [environment]="environment()" />

      <p class="dialog-consequence">
        Every connected app gets <span class="dialog-code text-stop">{{ off() }}</span> within a
        second.
        {{ resumeNote() }}
      </p>

      <div class="dialog-compare">
        <div class="dialog-compare__side">
          <span class="dialog-compare__label">Now</span>
          <span>{{ current().sentence }}</span>
        </div>
        <app-icon class="dialog-compare__arrow" name="arrow" />
        <div class="dialog-compare__side dialog-compare__side--after">
          <span class="dialog-compare__label">After</span>
          <span class="text-stop">{{ off() }} for everyone</span>
        </div>
      </div>

      <label class="dialog-confirm">
        <span>
          Type <span class="dialog-code dialog-confirm__match">{{ flag().key }}</span> to confirm
        </span>
        <input
          class="input input--code"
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
