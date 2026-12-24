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
        <span class="dialog-subject">{{ project().name }}</span> ·
        <span class="dialog-code">{{ project().key }}</span>
      </p>

      <p class="dialog-consequence">
        Everything in the project goes with it. Apps using its SDK keys stop getting flag changes at
        once, and are <strong class="text-stop">refused</strong> from then on.
      </p>

      <dl class="counts">
        <div class="count">
          <dt>Environments</dt>
          <dd>{{ project().environments.length }}</dd>
        </div>
        <div class="count">
          <dt>Flags</dt>
          <dd>{{ project().flagCount }}</dd>
        </div>
        <div class="count">
          <dt>SDK keys</dt>
          <dd [class.text-stop]="project().sdkKeyCount > 0">{{ project().sdkKeyCount }}</dd>
        </div>
      </dl>

      <label class="dialog-confirm">
        <span>
          Type <span class="dialog-code dialog-confirm__match">{{ project().key }}</span> to confirm
        </span>
        <input
          class="input input--code"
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
    .counts {
      display: flex;
      margin: 0;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-box);
    }

    .count {
      display: flex;
      flex: 1 1 0;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      padding: 14px 16px;

      & + & {
        border-left: 1px solid var(--color-rule);
      }

      dt {
        font-size: 13px;
        line-height: 18px;
        color: var(--color-slate);
      }

      dd {
        margin: 0;
        font-family: var(--font-code);
        font-size: 22px;
        font-weight: 600;
        line-height: 28px;
      }

      @media (max-width: 599px) {
        padding-inline: 12px;
      }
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
