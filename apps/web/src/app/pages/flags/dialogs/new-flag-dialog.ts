import { Component, computed, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FLAG_KEY_PATTERN, FlagType } from '@jdevel/switchyard-common';
import { toFlagKey } from '../../../flags/flag-serving';
import { Field } from '../../../ui/field';
import { Icon } from '../../../ui/icon';
import { Modal } from '../../../ui/modal';
import { DialogForm } from './dialog-form';
import { DialogHint } from './dialog-parts';

/** Creates a flag, off everywhere except the environments ticked at the bottom. */
@Component({
  selector: 'app-new-flag-dialog',
  imports: [Modal, Field, FormsModule, Icon, DialogHint],
  templateUrl: './new-flag-dialog.html',
  styles: `
    .values {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .value {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .values__hint {
      padding-block: 2px;
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }
  `,
})
export class NewFlagDialog extends DialogForm {
  protected readonly FlagType = FlagType;

  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly type = signal<FlagType>(FlagType.Boolean);
  protected readonly values = signal<readonly string[]>(['', '']);

  /** The key follows the name until it is edited by hand. */
  private readonly customKey = signal<string | null>(null);
  protected readonly key = computed(() => this.customKey() ?? toFlagKey(this.name()));
  protected readonly keyEdited = computed(() => this.customKey() !== null);

  protected readonly offHint = computed(
    () =>
      `Off serves ${this.type() === FlagType.Boolean ? 'false' : 'the control'}. ` +
      'Add rollouts and targeting from the list.',
  );

  protected readonly environments = this.store.environments;
  /** Starts on outside production, where trying a new flag is safe. */
  protected readonly enabledIn = linkedSignal(
    (): ReadonlySet<string> =>
      new Set(
        this.environments()
          .filter((env) => !env.production)
          .slice(0, 1)
          .map((env) => env.key),
      ),
  );

  private readonly keyProblem = computed(() => {
    const key = this.key();
    if (!FLAG_KEY_PATTERN.test(key)) {
      return 'Keys use lowercase letters, digits and dashes, starting with a letter.';
    }
    return this.store.flags().some((flag) => flag.key === key)
      ? `A flag with the key "${key}" already exists.`
      : null;
  });

  private readonly valuesProblem = computed(() => {
    if (this.type() !== FlagType.Variants) {
      return null;
    }
    const values = this.values().map((value) => value.trim());
    if (values.some((value) => !value)) {
      return 'Fill in every value, or remove the empty ones.';
    }
    return new Set(values).size === values.length ? null : 'Each value must be different.';
  });

  protected readonly problem = computed(() => {
    if (!this.name().trim()) {
      return 'Give the flag a name.';
    }
    return this.keyProblem() ?? this.valuesProblem();
  });

  protected readonly showKeyProblem = computed(() => this.attempted() && !!this.keyProblem());

  protected editKey(key: string): void {
    this.customKey.set(key);
  }

  protected setValue(index: number, value: string): void {
    this.values.update((values) => values.map((current, i) => (i === index ? value : current)));
  }

  protected addValue(): void {
    this.values.update((values) => [...values, '']);
  }

  protected removeValue(index: number): void {
    this.values.update((values) => values.filter((_, i) => i !== index));
  }

  protected toggleEnvironment(key: string): void {
    this.enabledIn.update((keys) => {
      const next = new Set(keys);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  protected create(): void {
    void this.submitWith(() =>
      this.store.create({
        key: this.key(),
        name: this.name(),
        description: this.description(),
        type: this.type(),
        values:
          this.type() === FlagType.Variants
            ? this.values().map((value) => value.trim())
            : undefined,
        enabledIn: [...this.enabledIn()],
      }),
    );
  }
}
