import { Component, computed, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  type FlagValue,
  TargetingOperator,
  type TargetingRuleDto,
  type TargetingStrategyDto,
  offValue,
  onValue,
} from '@jdevel/switchyard-common';
import { OPERATOR_LABELS, USER_ATTRIBUTES, formatValue } from '../../../flags/flag-serving';
import { Modal } from '../../../ui/modal';
import { PixelIcon } from '../../../ui/pixel-icon';
import { FlagEditDialog } from './dialog-form';
import { DialogHint, FlagContext } from './dialog-parts';

/** A rule as the form holds it, with the value being typed before it becomes a chip. */
interface RuleDraft extends TargetingRuleDto {
  readonly draft: string;
}

/** Serves values by user attributes: ordered rules, first match wins, then a fallback. */
@Component({
  selector: 'app-targeting-dialog',
  imports: [Modal, FormsModule, PixelIcon, FlagContext, DialogHint],
  templateUrl: './targeting-dialog.html',
  styleUrl: './targeting-dialog.scss',
})
export class TargetingDialog extends FlagEditDialog {
  protected readonly formatValue = formatValue;
  protected readonly attributes = USER_ATTRIBUTES;
  protected readonly operators = Object.values(TargetingOperator).map((value) => ({
    value,
    label: OPERATOR_LABELS[value],
  }));

  private readonly existing = computed((): TargetingStrategyDto | null => {
    const strategy = this.state().strategy;
    return strategy.kind === 'targeting' ? strategy : null;
  });

  protected readonly rules = linkedSignal(
    (): readonly RuleDraft[] =>
      this.existing()?.rules.map((rule) => toDraft(rule)) ?? [this.blankRule()],
  );

  protected readonly fallthrough = linkedSignal(
    (): FlagValue => this.existing()?.fallthrough ?? offValue(this.flag()),
  );

  /** The rules with any half-typed value counted in, as they will be saved. */
  private readonly committedRules = computed((): TargetingRuleDto[] =>
    this.rules().map((rule) => ({
      attribute: rule.attribute.trim(),
      operator: rule.operator,
      values: withValue(rule.values, rule.draft),
      serve: rule.serve,
    })),
  );

  protected readonly problem = computed(() => {
    const rules = this.committedRules();
    if (rules.length === 0) {
      return 'Add at least one rule.';
    }
    if (rules.some((rule) => !rule.attribute)) {
      return 'Every rule needs an attribute.';
    }
    return rules.some((rule) => rule.values.length === 0)
      ? 'Every rule needs at least one value.'
      : null;
  });

  protected readonly hint = computed(
    () => this.replacing('targeting') ?? 'Rules run top to bottom. First match wins.',
  );

  protected ruleNumber(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  protected setRule(index: number, change: Partial<RuleDraft>): void {
    this.rules.update((rules) =>
      rules.map((rule, i) => (i === index ? { ...rule, ...change } : rule)),
    );
  }

  /** Enter or a comma turns the typed value into a chip; Backspace on nothing removes the last. */
  protected onValueKeydown(index: number, event: KeyboardEvent): void {
    const rule = this.rules()[index];
    if (!rule) {
      return;
    }
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.setRule(index, { values: withValue(rule.values, rule.draft), draft: '' });
    } else if (event.key === 'Backspace' && !rule.draft && rule.values.length > 0) {
      this.setRule(index, { values: rule.values.slice(0, -1) });
    }
  }

  protected removeValue(index: number, valueIndex: number): void {
    const rule = this.rules()[index];
    if (rule) {
      this.setRule(index, { values: rule.values.filter((_, i) => i !== valueIndex) });
    }
  }

  protected addRule(): void {
    this.rules.update((rules) => [...rules, this.blankRule()]);
  }

  protected removeRule(index: number): void {
    this.rules.update((rules) => rules.filter((_, i) => i !== index));
  }

  /** Moves a rule up (-1) or down (+1), since order decides which rule wins. */
  protected moveRule(index: number, offset: -1 | 1): void {
    this.rules.update((rules) => {
      const target = index + offset;
      const moved = rules[index];
      const swapped = rules[target];
      if (!moved || !swapped) {
        return rules;
      }
      const next = [...rules];
      next[index] = swapped;
      next[target] = moved;
      return next;
    });
  }

  protected submit(): void {
    void this.save({
      strategy: {
        kind: 'targeting',
        rules: this.committedRules(),
        fallthrough: this.fallthrough(),
      },
    });
  }

  private blankRule(): RuleDraft {
    return toDraft({
      attribute: '',
      operator: TargetingOperator.IsOneOf,
      values: [],
      serve: onValue(this.flag()),
    });
  }
}

function toDraft(rule: TargetingRuleDto): RuleDraft {
  return {
    attribute: rule.attribute,
    operator: rule.operator,
    values: rule.values,
    serve: rule.serve,
    draft: '',
  };
}

/** `values` with `draft` added when it is new and not blank. */
function withValue(values: readonly string[], draft: string): string[] {
  const value = draft.trim();
  return value && !values.includes(value) ? [...values, value] : [...values];
}
