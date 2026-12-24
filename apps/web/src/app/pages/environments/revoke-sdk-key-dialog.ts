import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto, SdkKeyDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { describeLastUsed, keyPrefix } from '../../sdk-keys/sdk-key-format';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { Icon } from '../../ui/icon';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint, EnvironmentName } from '../flags/dialogs/dialog-parts';

/**
 * Confirms revoking an SDK key, which you do by typing its name, in every environment:
 * apps using it are cut off at once, and there is no undo.
 */
@Component({
  selector: 'app-revoke-sdk-key-dialog',
  imports: [Modal, FormsModule, Icon, DialogHint, EnvironmentName],
  template: `
    <app-modal
      heading="Revoke key?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="revoke()"
    >
      <p modalSubtitle>
        <span class="dialog-subject">{{ sdkKey().name }}</span> ·
        <span class="dialog-code">{{ prefix() }}…</span> ·
        <app-environment-name [environment]="environment()" />
      </p>

      <p class="dialog-consequence">
        Apps using this key stop getting flag changes at once, and are
        <strong class="text-stop">refused</strong> from then on. Ship a new key to those apps first.
      </p>

      <div class="dialog-compare">
        <div class="dialog-compare__side">
          <span class="dialog-compare__label">Now</span>
          <span [class]="nowTone()">{{ now() }}</span>
        </div>
        <app-icon class="dialog-compare__arrow" name="arrow" />
        <div class="dialog-compare__side dialog-compare__side--after">
          <span class="dialog-compare__label">After</span>
          <span class="text-stop">refused, 401</span>
        </div>
      </div>

      <label class="dialog-confirm">
        <span>
          Type <span class="dialog-confirm__match">{{ sdkKey().name }}</span> to confirm
        </span>
        <input class="input" autofocus autocomplete="off" spellcheck="false" [(ngModel)]="typed" />
      </label>

      <app-dialog-hint modalHint [problem]="message()">Can't be undone.</app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--danger-solid" [disabled]="!confirmed() || saving()">
          {{ saving() ? 'Revoking…' : 'Revoke key' }}
        </button>
      </ng-container>
    </app-modal>
  `,
})
export class RevokeSdkKeyDialog extends DialogForm {
  readonly sdkKey = input.required<SdkKeyDto>();
  readonly environment = input.required<EnvironmentDto>();

  private readonly keys = inject(SdkKeysStore);
  private readonly clock = inject(CLOCK);

  protected readonly typed = signal('');
  protected readonly confirmed = computed(() => this.typed().trim() === this.sdkKey().name);
  protected readonly prefix = computed(() => keyPrefix(this.sdkKey().key));

  private readonly lastUsed = computed(() =>
    describeLastUsed(this.sdkKey().lastUsedAt, this.clock()),
  );
  protected readonly now = computed(() =>
    this.lastUsed().tone === 'never' ? 'never used' : `used ${this.lastUsed().text}`,
  );
  protected readonly nowTone = computed(() =>
    this.lastUsed().tone === 'recent' ? 'text-go' : 'text-muted',
  );

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.sdkKey().name} to confirm.`,
  );

  protected revoke(): void {
    void this.submitWith(() => this.keys.revoke(this.sdkKey()));
  }
}
