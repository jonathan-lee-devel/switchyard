import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type AbTestStrategyDto, type FlagValue, FlagType } from '@jdevel/switchyard-common';
import { evenWeights, formatValue, totalWeight, variantColor } from '../../../flags/flag-serving';
import { shortDuration } from '../../../flags/time';
import { Icon } from '../../../ui/icon';
import { Meter, type MeterSegment } from '../../../ui/meter';
import { Modal } from '../../../ui/modal';
import { UserAttributesStore } from '../../../user-attributes/user-attributes-store';
import { FlagEditDialog } from './dialog-form';
import { BucketByField, DialogHint, FlagContext } from './dialog-parts';

interface VariantDraft {
  readonly value: FlagValue;
  readonly weight: number;
}

const MIN_VARIANTS = 2;

/**
 * Splits traffic between a flag's values by weight. A variant flag's values can be
 * edited, added and removed here; a boolean flag tests false against true. Picking a
 * winner ends the test and serves that value to everyone.
 */
@Component({
  selector: 'app-ab-test-dialog',
  imports: [Modal, Meter, FormsModule, Icon, FlagContext, DialogHint, BucketByField],
  templateUrl: './ab-test-dialog.html',
  styleUrl: './ab-test-dialog.scss',
})
export class AbTestDialog extends FlagEditDialog {
  private readonly attributes = inject(UserAttributesStore);
  protected readonly formatValue = formatValue;
  protected readonly variantColor = variantColor;

  private readonly existing = computed((): AbTestStrategyDto | null => {
    const strategy = this.state().strategy;
    return strategy.kind === 'ab-test' ? strategy : null;
  });
  protected readonly isRunning = computed(() => this.existing() !== null);

  protected readonly editableValues = computed(() => this.flag().type === FlagType.Variants);

  protected readonly variants = linkedSignal((): readonly VariantDraft[] => {
    const existing = this.existing();
    if (existing) {
      return existing.variants;
    }
    const weights = evenWeights(this.flag().values.length);
    return this.flag().values.map((value, i) => ({ value, weight: weights[i] ?? 0 }));
  });

  protected readonly bucketBy = linkedSignal(
    () => this.existing()?.bucketBy ?? this.attributes.defaultBucketBy(),
  );
  protected readonly picking = signal(false);

  protected readonly total = computed(() => totalWeight(this.variants()));

  protected readonly segments = computed((): MeterSegment[] =>
    this.variants().map((variant, i) => ({
      percentage: variant.weight,
      color: variantColor(i).fill,
      label: `${this.letter(i)} · ${variant.weight}%`,
      labelColor: variantColor(i).text,
    })),
  );

  protected readonly running = computed(() => {
    const existing = this.existing();
    return existing
      ? `Running ${shortDuration(this.now() - Date.parse(existing.startedAt))}`
      : 'Not started';
  });

  protected readonly problem = computed(() => {
    const variants = this.variants();
    if (variants.length < MIN_VARIANTS) {
      return 'An A/B test needs at least two variants.';
    }
    if (this.editableValues()) {
      const values = variants.map((variant) => String(variant.value).trim());
      if (values.some((value) => !value)) {
        return 'Give every variant a value.';
      }
      if (new Set(values).size !== values.length) {
        return 'Each variant needs a different value.';
      }
    }
    if (variants.some((variant) => !Number.isInteger(variant.weight) || variant.weight < 0)) {
      return 'Weights are whole numbers from 0 to 100.';
    }
    return this.total() === 100 ? null : `Weights add up to ${this.total()}%. Make them 100.`;
  });

  protected readonly replacingNote = computed(() => this.replacing('ab-test'));

  protected letter(index: number): string {
    return String.fromCharCode(65 + (index % 26));
  }

  protected setVariant(index: number, change: Partial<VariantDraft>): void {
    this.variants.update((variants) =>
      variants.map((variant, i) => (i === index ? { ...variant, ...change } : variant)),
    );
  }

  protected addVariant(): void {
    this.variants.update((variants) => [...variants, { value: '', weight: 0 }]);
  }

  protected removeVariant(index: number): void {
    this.variants.update((variants) => variants.filter((_, i) => i !== index));
  }

  protected splitEvenly(): void {
    const weights = evenWeights(this.variants().length);
    this.variants.update((variants) =>
      variants.map((variant, i) => ({ ...variant, weight: weights[i] ?? 0 })),
    );
  }

  protected submit(): void {
    const variants = this.cleanVariants();
    void this.save({
      strategy: {
        kind: 'ab-test',
        variants,
        bucketBy: this.bucketBy(),
        startedAt: this.existing()?.startedAt ?? new Date(this.now()).toISOString(),
      },
      ...this.valuesChange(variants),
    });
  }

  /** Ends the test, serving `value` to everyone. */
  protected ship(value: FlagValue): void {
    void this.save({
      strategy: { kind: 'everyone', serve: value },
      ...this.valuesChange(this.cleanVariants()),
    });
  }

  private cleanVariants(): VariantDraft[] {
    return this.variants().map((variant) => ({
      value: typeof variant.value === 'string' ? variant.value.trim() : variant.value,
      weight: variant.weight,
    }));
  }

  /** A variant flag's values follow its variants, so new and removed ones are saved. */
  private valuesChange(variants: readonly VariantDraft[]): { values?: string[] } {
    return this.editableValues()
      ? { values: variants.map((variant) => String(variant.value)) }
      : {};
  }
}
