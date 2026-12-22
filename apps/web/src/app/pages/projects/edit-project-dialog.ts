import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ProjectDto } from '@jdevel/switchyard-common';
import { ProjectsStore } from '../../projects/projects-store';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/** Renames a project. Its key can't change; deleting it starts from the danger zone. */
@Component({
  selector: 'app-edit-project-dialog',
  imports: [Modal, Field, FormsModule, DialogHint],
  template: `
    <app-modal heading="Edit project" (dismissed)="closed.emit()" (submitted)="save()">
      <p modalSubtitle>{{ project().key }} · created {{ created() }}</p>

      <div class="dialog-columns">
        <label appField="Name">
          <input
            class="input"
            autofocus
            autocomplete="off"
            [(ngModel)]="name"
            [attr.aria-invalid]="attempted() && !name().trim()"
          />
        </label>
        <label appField="Key" meta="can't change">
          <input class="input input--code key--locked" readonly [value]="project().key" />
        </label>
      </div>

      <section class="danger" aria-labelledby="danger-zone">
        <h3 id="danger-zone" class="label danger__label">Danger zone</h3>
        <div class="danger__box">
          <div class="danger__text">
            <span class="label danger__title">Delete this project</span>
            <span class="danger__body">
              Its {{ project().environments.length }} environments, {{ project().flagCount }} flags
              and {{ project().sdkKeyCount }} SDK keys go with it.
            </span>
          </div>
          <button type="button" class="btn btn--sm btn--danger" (click)="deleteRequested.emit()">
            Delete…
          </button>
        </div>
      </section>

      <app-dialog-hint modalHint [problem]="message()">
        <span class="dialog-key">esc</span> to cancel
      </app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--primary" [disabled]="saving()">
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .key--locked {
      border-style: dashed;
      background: none;
      color: var(--color-muted);
    }

    .danger {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .danger__label {
      font-size: 12px;
      font-weight: 400;
      line-height: 16px;
      letter-spacing: var(--tracking-wider);
      text-transform: uppercase;
      color: var(--color-danger);
    }

    .danger__box {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 20px;
      padding: 16px;
      border: 2px solid color-mix(in srgb, var(--color-danger) 45%, transparent);
      background-color: color-mix(in srgb, var(--color-danger) 5%, transparent);
    }

    .danger__text {
      display: flex;
      flex: 1 1 0;
      flex-direction: column;
      gap: 6px;
      min-width: 220px;
    }

    .danger__title {
      font-size: 14px;
      line-height: 16px;
      text-transform: uppercase;
    }

    .danger__box .btn {
      flex-shrink: 0;
    }

    .danger__body {
      font-size: 13px;
      line-height: 18px;
      color: var(--color-muted);
    }
  `,
})
export class EditProjectDialog extends DialogForm {
  readonly project = input.required<ProjectDto>();
  /** Asks the page to swap this dialog for the delete confirmation. */
  readonly deleteRequested = output();

  private readonly projects = inject(ProjectsStore);

  /** Starts as the project's name; ngModel writes what you type. */
  protected readonly name = linkedSignal(() => this.project().name);

  protected readonly created = computed(() =>
    new Date(this.project().createdAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  );

  protected readonly problem = computed(() =>
    this.name().trim() ? null : 'Give the project a name.',
  );

  protected save(): void {
    void this.submitWith(() =>
      this.projects.update(this.project().key, { name: this.name().trim() }),
    );
  }
}
