import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvironmentDto, SdkKeyDto } from '@jdevel/switchyard-common';
import { CLOCK } from '../../clock';
import { describeLastUsed, keyPrefix } from '../../sdk-keys/sdk-key-format';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/**
 * Confirms revoking an SDK key, which you do by typing its name, in every environment:
 * apps using it are cut off at once, and there is no undo.
 */
@Component({
  selector: 'app-revoke-sdk-key-dialog',
  imports: [Modal, FormsModule, DialogHint],
  template: `
    <app-modal
      heading="Revoke key?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="revoke()"
    >
      <p modalSubtitle>
        <span class="name">{{ sdkKey().name }}</span> · {{ prefix() }}… ·
        <span [class.text-danger]="environment().production">{{
          environment().name.toLowerCase()
        }}</span>
      </p>

      <p class="consequence">
        Apps using this key stop getting flag changes at once, and are
        <span class="text-danger">refused</span> from then on. Ship a new key to those apps first.
      </p>

      <div class="compare">
        <div class="compare__side">
          <span class="dialog-section__label">Now</span>
          <span [class]="nowTone()">{{ now() }}</span>
        </div>
        <span class="compare__arrow" aria-hidden="true">→</span>
        <div class="compare__side compare__side--after">
          <span class="dialog-section__label">After</span>
          <span class="text-danger">refused, 401</span>
        </div>
      </div>

      <label class="confirm">
        <span class="text-muted">
          Type <span class="confirm__name">{{ sdkKey().name }}</span> to confirm
        </span>
        <input
          class="input confirm__input"
          autofocus
          autocomplete="off"
          spellcheck="false"
          [(ngModel)]="typed"
        />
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
  styles: `
    .name,
    .confirm__name {
      color: var(--color-text);
    }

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

    .confirm__input:focus {
      border-color: var(--color-danger);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 18%, transparent);
    }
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
    this.lastUsed().tone === 'recent' ? 'text-primary' : 'text-muted',
  );

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.sdkKey().name} to confirm.`,
  );

  protected revoke(): void {
    void this.submitWith(() => this.keys.revoke(this.sdkKey()));
  }
}
