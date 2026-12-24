import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DEFAULT_ENVIRONMENTS, PROJECT_KEY_PATTERN } from '@jdevel/switchyard-common';
import { toFlagKey } from '../../flags/flag-serving';
import { projectHome } from '../../projects/project-guards';
import { ProjectsStore } from '../../projects/projects-store';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { DialogForm } from '../flags/dialogs/dialog-form';
import { DialogHint } from '../flags/dialogs/dialog-parts';

/**
 * Creates a project: its name and the permanent key admin URLs name it by. It shows the
 * environments the project starts with, and opens the project once it exists.
 */
@Component({
  selector: 'app-new-project-dialog',
  imports: [Modal, Field, FormsModule, DialogHint],
  template: `
    <app-modal heading="New project" (dismissed)="closed.emit()" (submitted)="create()">
      <p modalSubtitle>An app or product, with its own environments, flags and SDK keys.</p>

      <div class="dialog-columns">
        <label appField="Name">
          <input
            class="input"
            autofocus
            autocomplete="off"
            placeholder="Checkout Web"
            [(ngModel)]="name"
            [attr.aria-invalid]="attempted() && !name().trim()"
          />
        </label>
        <label appField="Key" [meta]="keyEdited() ? 'custom · permanent' : 'permanent'">
          <input
            class="input input--code"
            autocomplete="off"
            spellcheck="false"
            placeholder="checkout-web"
            [ngModel]="key()"
            (ngModelChange)="editKey($event)"
            [attr.aria-invalid]="showKeyProblem()"
          />
        </label>
      </div>

      <section class="dialog-section" aria-labelledby="starts-with">
        <div class="dialog-section__head">
          <h3 id="starts-with" class="dialog-section__label">Starts with</h3>
          <span class="dialog-section__note"
            >{{ environments.length }} environments · no flags</span
          >
        </div>
        <ul class="starts__list">
          @for (env of environments; track env.key) {
            <li class="starts__env">
              <span
                class="status-dot starts__marker"
                [class.text-stop]="env.production"
                aria-hidden="true"
              ></span>
              <span class="starts__name">{{ env.name }}</span>
              <span class="starts__key">{{ env.key }}</span>
              @if (env.production) {
                <span class="pill pill--stop">Production</span>
              }
            </li>
          }
        </ul>
        <p class="starts__note">
          Add or remove environments later on the project's Environments page. The key names the
          project in admin URLs, so it can't change.
        </p>
      </section>

      <app-dialog-hint modalHint [problem]="message()">
        <span class="dialog-key">esc</span> to cancel
      </app-dialog-hint>
      <ng-container modalActions>
        <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
        <button type="submit" class="btn btn--primary" [disabled]="saving()">
          {{ saving() ? 'Creating…' : 'Create project' }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .starts__list {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-box);
      background-color: var(--color-wash);
      list-style: none;
    }

    .starts__env {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      padding: 8px 16px;
      line-height: 20px;

      & + & {
        border-top: 1px solid var(--color-rule);
      }
    }

    .starts__marker:not(.text-stop) {
      color: var(--color-rule-strong);
    }

    .starts__name {
      flex-shrink: 0;
      width: 112px;
      font-size: 15px;
      font-weight: 500;
    }

    .starts__key {
      flex-grow: 1;
      font-family: var(--font-code);
      font-size: 13px;
      color: var(--color-slate);
    }

    .starts__note {
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    // The red dot already marks production where there is no room for the tag.
    @media (max-width: 419px) {
      .starts__env .pill {
        display: none;
      }
    }
  `,
})
export class NewProjectDialog extends DialogForm {
  private readonly projects = inject(ProjectsStore);
  private readonly router = inject(Router);

  protected readonly environments = DEFAULT_ENVIRONMENTS;
  protected readonly name = signal('');

  /** The key follows the name until it is edited by hand. */
  private readonly customKey = signal<string | null>(null);
  protected readonly key = computed(() => this.customKey() ?? toFlagKey(this.name()));
  protected readonly keyEdited = computed(() => this.customKey() !== null);

  private readonly keyProblem = computed(() => {
    const key = this.key();
    if (!PROJECT_KEY_PATTERN.test(key)) {
      return 'Keys use lowercase letters, digits and dashes, starting with a letter.';
    }
    return this.projects.projects().some((project) => project.key === key)
      ? `A project with the key "${key}" already exists.`
      : null;
  });

  protected readonly problem = computed(() =>
    this.name().trim() ? this.keyProblem() : 'Give the project a name.',
  );

  protected readonly showKeyProblem = computed(() => this.attempted() && !!this.keyProblem());

  protected editKey(key: string): void {
    this.customKey.set(key);
  }

  protected create(): void {
    void this.submitWith(async () => {
      const created = await this.projects.create({ key: this.key(), name: this.name().trim() });
      await this.router.navigateByUrl(projectHome(created.key));
    });
  }
}
