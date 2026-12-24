import { Component, computed, inject, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  type RolloutStepDto,
  type RolloutStrategyDto,
  onValue,
  rolloutProgress,
} from '@jdevel/switchyard-common';
import { type RolloutStepStatus, formatValue, stepStatus } from '../../../flags/flag-serving';
import {
  DAY_MS,
  formatDateTime,
  fromDateTimeLocal,
  timeUntil,
  toDateTimeLocal,
} from '../../../flags/time';
import { Icon } from '../../../ui/icon';
import { Modal } from '../../../ui/modal';
import { UserAttributesStore } from '../../../user-attributes/user-attributes-store';
import { FlagEditDialog } from './dialog-form';
import { BucketByField, DialogHint, FlagContext } from './dialog-parts';

/** A step as the form holds it: started steps keep their exact time and cannot change. */
interface StepDraft {
  readonly percentage: number;
  /** An `<input type="datetime-local">` value. */
  readonly startsAt: string;
  /** The saved time of a step that had started when the dialog opened. */
  readonly startedAt?: string;
}

const METER_BLOCKS = 20;

/** Sets up or edits a gradual rollout: a schedule of growing percentages. */
@Component({
  selector: 'app-rollout-dialog',
  imports: [Modal, FormsModule, Icon, FlagContext, DialogHint, BucketByField],
  templateUrl: './rollout-dialog.html',
  styleUrl: './rollout-dialog.scss',
})
export class RolloutDialog extends FlagEditDialog {
  private readonly attributes = inject(UserAttributesStore);
  protected readonly formatDateTime = formatDateTime;
  protected readonly blocks = Array.from({ length: METER_BLOCKS }, (_, i) => i);

  protected readonly existing = computed((): RolloutStrategyDto | null => {
    const strategy = this.state().strategy;
    return strategy.kind === 'rollout' ? strategy : null;
  });

  protected readonly steps = linkedSignal((): readonly StepDraft[] => {
    const existing = this.existing();
    if (!existing) {
      return defaultPlan(this.now());
    }
    const started = rolloutProgress(existing, this.now()).liveIndex;
    return existing.steps.map((step, i): StepDraft => ({
      percentage: step.percentage,
      startsAt: toDateTimeLocal(step.startsAt),
      startedAt: i <= started ? step.startsAt : undefined,
    }));
  });

  protected readonly serves = computed(() => formatValue(onValue(this.flag())));

  protected readonly bucketBy = linkedSignal(
    () => this.existing()?.bucketBy ?? this.attributes.defaultBucketBy(),
  );
  /** When the saved rollout was paused, or null while it runs. */
  private readonly pausedAt = computed(() => this.existing()?.pausedAt ?? null);
  protected readonly paused = computed(() => this.pausedAt() !== null);

  /** The steps as the API takes them, or null while one has no valid time. */
  private readonly parsedSteps = computed((): RolloutStepDto[] | null => {
    const steps = this.steps().map((step) => ({
      percentage: step.percentage,
      startsAt: step.startedAt ?? fromDateTimeLocal(step.startsAt),
    }));
    return steps.every((step): step is RolloutStepDto => step.startsAt !== null) ? steps : null;
  });

  protected readonly progress = computed(() =>
    rolloutProgress({ steps: this.parsedSteps() ?? [], pausedAt: this.pausedAt() }, this.now()),
  );

  protected readonly filledBlocks = computed(() =>
    Math.round((this.progress().percentage / 100) * METER_BLOCKS),
  );

  protected readonly badge = computed(
    (): { label: string; tone: 'idle' | 'running' | 'complete' } => {
      const progress = this.progress();
      if (!this.existing()) {
        return { label: 'New', tone: 'idle' };
      }
      if (this.paused()) {
        return { label: 'Paused', tone: 'idle' };
      }
      if (progress.liveIndex < 0) {
        return { label: 'Scheduled', tone: 'idle' };
      }
      return progress.next || progress.percentage < 100
        ? { label: 'Running', tone: 'running' }
        : { label: 'Complete', tone: 'complete' };
    },
  );

  protected readonly since = computed(() => {
    const live = this.parsedSteps()?.[this.progress().liveIndex];
    return live ? `since ${formatDateTime(live.startsAt)}` : 'not started';
  });

  protected readonly problem = computed(() => {
    const steps = this.parsedSteps();
    if (this.steps().length === 0) {
      return 'Add at least one step.';
    }
    if (!steps) {
      return 'Give every step a start time.';
    }
    if (
      steps.some(
        (step) =>
          !Number.isInteger(step.percentage) || step.percentage < 1 || step.percentage > 100,
      )
    ) {
      return 'Percentages are whole numbers from 1 to 100.';
    }
    for (let i = 1; i < steps.length; i++) {
      const [before, step] = [steps[i - 1], steps[i]];
      if (step.percentage <= before.percentage) {
        return 'Each step needs a higher percentage than the one before.';
      }
      if (Date.parse(step.startsAt) <= Date.parse(before.startsAt)) {
        return 'Each step needs to start after the one before.';
      }
    }
    return null;
  });

  protected readonly hint = computed(
    () =>
      this.replacing('rollout') ??
      (this.state().enabled
        ? 'Streams live on save.'
        : 'The flag is off here: the rollout runs once you turn it on.'),
  );

  protected status(index: number): string {
    const status = stepStatus(index, this.progress());
    if (status !== 'upcoming') {
      return status === 'live' ? 'Live' : 'Done';
    }
    const startsAt = this.parsedSteps()?.[index]?.startsAt;
    return startsAt ? timeUntil(startsAt, this.now()) : '';
  }

  protected stepState(index: number): RolloutStepStatus {
    return stepStatus(index, this.progress());
  }

  protected setStep(index: number, change: Partial<StepDraft>): void {
    this.steps.update((steps) =>
      steps.map((step, i) => (i === index ? { ...step, ...change } : step)),
    );
  }

  protected addStep(): void {
    this.steps.update((steps) => {
      const last = steps.at(-1);
      const lastTime = last
        ? (fromDateTimeLocal(last.startsAt) ?? new Date(this.now()).toISOString())
        : null;
      return [
        ...steps,
        {
          percentage: Math.min(100, (last?.percentage ?? 0) + 25),
          startsAt: toDateTimeLocal(
            new Date((lastTime ? Date.parse(lastTime) : this.now()) + DAY_MS).toISOString(),
          ),
        },
      ];
    });
  }

  protected removeStep(index: number): void {
    this.steps.update((steps) => steps.filter((_, i) => i !== index));
  }

  protected submit(): void {
    void this.save({
      strategy: {
        kind: 'rollout',
        serve: onValue(this.flag()),
        steps: this.parsedSteps() ?? [],
        bucketBy: this.bucketBy(),
      },
    });
  }

  /** Resuming moves the steps that had not started later by as long as it was paused. */
  protected togglePause(): void {
    if (this.existing()) {
      void this.save({ paused: !this.paused() });
    }
  }
}

/** 10% now, half in two days, everyone in four. */
function defaultPlan(now: number): StepDraft[] {
  const at = (days: number) => toDateTimeLocal(new Date(now + days * DAY_MS).toISOString());
  return [
    { percentage: 10, startsAt: at(0) },
    { percentage: 50, startsAt: at(2) },
    { percentage: 100, startsAt: at(4) },
  ];
}
