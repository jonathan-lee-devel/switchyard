import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ENVIRONMENT_KEY_PATTERN } from '@jdevel/switchyard-common';
import { toFlagKey } from '../../flags/flag-serving';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/** Picks "no flags" in the copy-from select, since a select's value is a string. */
const NO_FLAGS = '';

/**
 * Creates an environment: its name, a permanent key apps connect by, whether it is
 * production, and whether it starts with a copy of another environment's flags.
 */
@Component({
  selector: 'app-new-environment-dialog',
  imports: [Modal, Field, FormsModule, DialogHint],
  templateUrl: './new-environment-dialog.html',
  styles: `
    // Production is the red choice, as it is everywhere else in the admin.
    .dialog-choice--production {
      .dialog-choice__title {
        color: var(--color-danger);
      }

      &:has(:checked) {
        border-color: var(--color-danger);
        background-color: color-mix(in srgb, var(--color-danger) 7%, transparent);

        .dialog-choice__mark {
          border-color: var(--color-danger);
        }

        .dialog-choice__mark::after {
          background-color: var(--color-danger);
        }
      }
    }
  `,
})
export class NewEnvironmentDialog extends DialogForm {
  protected readonly NO_FLAGS = NO_FLAGS;

  protected readonly name = signal('');
  protected readonly production = signal(false);
  protected readonly copyFrom = signal(NO_FLAGS);
  protected readonly environments = this.store.environments;

  /** The key follows the name until it is edited by hand. */
  private readonly customKey = signal<string | null>(null);
  protected readonly key = computed(() => this.customKey() ?? toFlagKey(this.name()));
  protected readonly keyEdited = computed(() => this.customKey() !== null);

  protected readonly copyHint = computed(() => {
    const source = this.environments().find((env) => env.key === this.copyFrom());
    return source
      ? `Starts with every flag in ${source.name}, as it is there: on or off, rollout and targeting included.`
      : 'Starts with no flags. Pick an environment instead to copy its flags.';
  });

  private readonly keyProblem = computed(() => {
    const key = this.key();
    if (!ENVIRONMENT_KEY_PATTERN.test(key)) {
      return 'Keys use lowercase letters, digits and dashes, starting with a letter.';
    }
    return this.environments().some((env) => env.key === key)
      ? `An environment with the key "${key}" already exists.`
      : null;
  });

  protected readonly problem = computed(() =>
    this.name().trim() ? this.keyProblem() : 'Give the environment a name.',
  );

  protected readonly showKeyProblem = computed(() => this.attempted() && !!this.keyProblem());

  protected editKey(key: string): void {
    this.customKey.set(key);
  }

  protected create(): void {
    void this.submitWith(() =>
      this.store.createEnvironment({
        key: this.key(),
        name: this.name().trim(),
        production: this.production(),
        copyFrom: this.copyFrom() === NO_FLAGS ? null : this.copyFrom(),
      }),
    );
  }
}
