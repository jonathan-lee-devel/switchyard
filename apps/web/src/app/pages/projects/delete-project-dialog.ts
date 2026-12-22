import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ProjectDto } from '@jdevel/switchyard-common';
import { ProjectsStore } from '../../projects/projects-store';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/** Confirms deleting a project and everything in it, which you do by typing its key. */
@Component({
  selector: 'app-delete-project-dialog',
  imports: [Modal, FormsModule, DialogHint],
  template: `
    <app-modal
      heading="Delete project?"
      tone="danger"
      [width]="560"
      (dismissed)="closed.emit()"
      (submitted)="remove()"
    >
      <p modalSubtitle>
        <span class="name">{{ project().name }}</span> · {{ project().key }}
      </p>

      <p class="consequence">
        Everything in the project goes with it. Apps using its SDK keys stop getting flag changes at
        once, and are <span class="text-danger">refused</span> from then on.
      </p>

      <dl class="counts">
        <div class="count">
          <dt class="label">Environments</dt>
          <dd>{{ project().environments.length }}</dd>
        </div>
        <div class="count">
          <dt class="label">Flags</dt>
          <dd>{{ project().flagCount }}</dd>
        </div>
        <div class="count">
          <dt class="label">SDK keys</dt>
          <dd [class.text-danger]="project().sdkKeyCount > 0">{{ project().sdkKeyCount }}</dd>
        </div>
      </dl>

      <label class="confirm">
        <span class="text-muted">
          Type <span class="confirm__key">{{ project().key }}</span> to confirm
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
          {{ saving() ? 'Deleting…' : 'Delete project' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .name,
    .confirm__key {
      color: var(--color-text);
    }

    .consequence {
      font-size: 15px;
      line-height: 24px;
    }

    .counts {
      display: flex;
      margin: 0;
      border: 2px solid color-mix(in srgb, var(--color-danger) 45%, transparent);
      background-color: color-mix(in srgb, var(--color-danger) 6%, transparent);
    }

    .count {
      display: flex;
      flex: 1 1 0;
      flex-direction: column-reverse;
      gap: 8px;
      padding: 14px;

      & + & {
        border-left: 2px solid color-mix(in srgb, var(--color-danger) 25%, transparent);
      }

      dt {
        font-size: 12px;
        line-height: 16px;
        letter-spacing: var(--tracking-wider);
        text-transform: uppercase;
        color: var(--color-muted);
      }

      dd {
        margin: 0;
        font-family: var(--font-display);
        font-size: 18px;
        line-height: 22px;
      }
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
export class DeleteProjectDialog extends DialogForm {
  readonly project = input.required<ProjectDto>();

  private readonly projects = inject(ProjectsStore);

  protected readonly typed = signal('');
  protected readonly confirmed = computed(() => this.typed().trim() === this.project().key);

  protected readonly problem = computed(() =>
    this.confirmed() ? null : `Type ${this.project().key} to confirm.`,
  );

  protected remove(): void {
    void this.submitWith(() => this.projects.remove(this.project().key));
  }
}
