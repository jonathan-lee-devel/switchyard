import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SdkKeysStore } from '../../sdk-keys/sdk-keys-store';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/** The longest name the API takes. */
const MAX_NAME_LENGTH = 100;

/**
 * Issues an SDK key: a name to tell it apart, and the environment it reads, which
 * starts as the one whose keys are showing.
 */
@Component({
  selector: 'app-new-sdk-key-dialog',
  imports: [Modal, Field, FormsModule, DialogHint],
  template: `
    <app-modal
      heading="New SDK key"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="create()"
    >
      <p modalSubtitle>Give each app its own key, so you can revoke one without the others.</p>

      <label appField="Name">
        <input
          class="input"
          autofocus
          autocomplete="off"
          placeholder="Web app"
          [maxlength]="maxNameLength"
          [(ngModel)]="name"
          [attr.aria-invalid]="attempted() && !!problem()"
        />
      </label>

      <label appField="Environment" [hint]="environmentHint()">
        <select class="select" [(ngModel)]="environment">
          @for (env of environments(); track env.key) {
            <option [value]="env.key">{{ env.name }}</option>
          }
        </select>
      </label>

      <app-dialog-hint modalHint [problem]="message()">
        <span class="dialog-key">esc</span> to cancel
      </app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--primary" [disabled]="saving()">
          {{ saving() ? 'Creating…' : 'Create key' }}
        </button>
      </ng-container>
    </app-modal>
  `,
})
export class NewSdkKeyDialog extends DialogForm {
  /** The environment to start with. */
  readonly environmentKey = input.required<string>();
  /** The environment the new key reads, once it exists, so its keys can show. */
  readonly createdIn = output<string>();

  private readonly keys = inject(SdkKeysStore);

  protected readonly maxNameLength = MAX_NAME_LENGTH;
  protected readonly environments = this.store.environments;
  protected readonly name = signal('');
  protected readonly environment = linkedSignal(() => this.environmentKey());

  protected readonly environmentHint = computed(() => {
    const env = this.environments().find((candidate) => candidate.key === this.environment());
    const reads = env ? `Apps using this key read ${env.name}'s flags and nothing else.` : '';
    return `${reads} Keys are public, as they ship inside apps, and you can see one again here at any time.`.trim();
  });

  protected readonly problem = computed(() =>
    this.name().trim() ? null : 'Give the key a name, such as the app it goes in.',
  );

  protected create(): void {
    void this.submitWith(async () => {
      const created = await this.keys.create(this.environment(), { name: this.name().trim() });
      this.createdIn.emit(created.environment);
    });
  }
}
