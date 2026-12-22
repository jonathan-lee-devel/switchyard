import { Directive, type Signal, computed, inject, input, output, signal } from '@angular/core';
import {
  type EnvironmentDto,
  type FlagDto,
  type FlagEnvironmentStateDto,
  type FlagStrategyKind,
  type UpdateFlagDto,
} from '@jdevel/switchyard-common';
import { CLOCK } from '../../../clock';
import { STRATEGY_LABELS, environmentState } from '../../../flags/flag-serving';
import { FlagsStore, describeError } from '../../../flags/flags-store';

/**
 * What every flag dialog does with its form: it checks for a `problem` once you try to
 * submit, runs the request while showing that it is saving, closes when it succeeds and
 * shows the API's message when it fails.
 */
@Directive()
export abstract class DialogForm {
  readonly closed = output();

  protected readonly store = inject(FlagsStore);
  protected readonly saving = signal(false);
  /** True once a submit was tried, so problems show only after that. */
  protected readonly attempted = signal(false);
  private readonly failure = signal<string | null>(null);

  /** Why the form cannot be submitted as it stands, or null when it can. */
  protected abstract readonly problem: Signal<string | null>;

  /** What the footer hint should say instead of its usual text, if anything. */
  protected readonly message = computed(
    () => this.failure() ?? (this.attempted() ? this.problem() : null),
  );

  protected async submitWith(request: () => Promise<unknown>): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.attempted.set(true);
    if (this.problem()) {
      return;
    }
    this.saving.set(true);
    this.failure.set(null);
    try {
      await request();
      this.closed.emit();
    } catch (error) {
      this.failure.set(describeError(error));
    } finally {
      this.saving.set(false);
    }
  }
}

/** A dialog that changes one flag in one environment. */
@Directive()
export abstract class FlagEditDialog extends DialogForm {
  readonly flag = input.required<FlagDto>();
  readonly environment = input.required<EnvironmentDto>();

  protected readonly now = inject(CLOCK);

  protected readonly state = computed((): FlagEnvironmentStateDto =>
    environmentState(this.flag(), this.environment().key),
  );

  /** A note that saving `kind` replaces a different strategy the flag runs now. */
  protected replacing(kind: FlagStrategyKind): string | null {
    const current = this.state().strategy.kind;
    return current === kind || current === 'everyone'
      ? null
      : `Saving replaces the ${STRATEGY_LABELS[current].toLowerCase()} in ${this.environment().name.toLowerCase()}.`;
  }

  protected save(change: Omit<UpdateFlagDto, 'environment'>): Promise<void> {
    return this.submitWith(() =>
      this.store.update(this.flag().key, { environment: this.environment().key, ...change }),
    );
  }
}
