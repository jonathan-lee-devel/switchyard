import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { ProjectDto } from '@jdevel/switchyard-common';
import { projectPageUrl } from '../navigation';
import { CurrentProject } from '../projects/current-project';
import { ProjectsStore, projectInitials } from '../projects/projects-store';
import { Icon } from '../ui/icon';

/** How many projects the menu lists at once; typing narrows the rest down. */
export const SWITCHER_LIMIT = 8;

/** A project's name split around the first match of `query`, for highlighting it. */
export function splitMatch(
  name: string,
  query: string,
): { before: string; match: string; after: string } {
  const at = query ? name.toLowerCase().indexOf(query.toLowerCase()) : -1;
  return at < 0
    ? { before: name, match: '', after: '' }
    : {
        before: name.slice(0, at),
        match: name.slice(at, at + query.length),
        after: name.slice(at + query.length),
      };
}

/** Whether a project matches what was typed, by name or key. */
export function matchesProject(project: ProjectDto, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return !needle || project.name.toLowerCase().includes(needle) || project.key.includes(needle);
}

/**
 * The open project at the top of the sidebar. It opens a menu to find another one by
 * name or key, staying on the same page (Flags opens the other project's Flags), and
 * links to every project and to creating one.
 */
@Component({
  selector: 'app-project-switcher',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <span class="visually-hidden" id="switcher-label">Project</span>
    <button
      #button
      type="button"
      class="switcher__button"
      aria-describedby="switcher-label"
      aria-controls="switcher-menu"
      [attr.aria-expanded]="open()"
      [class.switcher__button--open]="open()"
      (click)="toggle()"
    >
      <span class="mark mark--current" aria-hidden="true">{{ initials() }}</span>
      <span class="switcher__text">
        <span class="switcher__name">{{ name() }}</span>
        <span class="switcher__detail switcher__key">{{ key() }}</span>
      </span>
      <app-icon class="switcher__chevron" name="updown" />
    </button>

    @if (open()) {
      <div id="switcher-menu" class="switcher__menu" role="dialog" aria-label="Switch project">
        <label class="switcher__search">
          <app-icon name="search" />
          <span class="visually-hidden">Find a project</span>
          <input
            class="switcher__input"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="Find a project"
            autofocus
            [(ngModel)]="query"
            (keydown.enter)="openFirst($event)"
          />
        </label>

        <div class="switcher__head">
          <span>{{ query().trim() ? 'Matches' : 'Projects' }}</span>
          <span>{{ matches().length }} of {{ store.projects().length }}</span>
        </div>

        <ul class="switcher__list">
          @for (project of shown(); track project.key) {
            @let parts = split(project.name);
            @let current = project.key === key();
            <li>
              <a
                class="switcher__row"
                [class.switcher__row--current]="current"
                [routerLink]="link(project.key)"
                [attr.aria-current]="current ? 'page' : null"
                (click)="close()"
              >
                <span class="mark" [class.mark--current]="current" aria-hidden="true">
                  {{ initialsOf(project.name) }}
                </span>
                <span class="switcher__text">
                  <span class="switcher__name">
                    {{ parts.before }}<mark class="switcher__match">{{ parts.match }}</mark
                    >{{ parts.after }}
                  </span>
                  <span class="switcher__detail">
                    <span class="switcher__key">{{ project.key }}</span> ·
                    {{ project.environments.length }} envs · {{ project.flagCount }} flags
                  </span>
                </span>
                @if (current) {
                  <span class="switcher__row-note">Current</span>
                }
              </a>
            </li>
          } @empty {
            <li class="switcher__empty">
              @if (store.status() === 'loading') {
                Loading projects…
              } @else {
                No project matches “{{ query().trim() }}”.
              }
            </li>
          }
        </ul>

        <div class="switcher__foot">
          <a class="switcher__foot-link" routerLink="/projects" (click)="close()">
            All projects →
          </a>
          <a
            class="switcher__foot-link switcher__foot-link--new"
            routerLink="/projects"
            [queryParams]="{ new: 1 }"
            (click)="close()"
          >
            + New project
          </a>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }

    .switcher__button {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 10px;
      border: 1px solid var(--color-rule-strong);
      border-radius: var(--radius-box);
      background-color: var(--color-panel);
      text-align: left;
      cursor: pointer;

      &:hover {
        border-color: var(--color-slate);
      }
    }

    .switcher__button--open {
      &,
      &:hover {
        border-color: var(--color-link);
        box-shadow: var(--ring-focus);
      }
    }

    .switcher__text {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      min-width: 0;
    }

    .switcher__name,
    .switcher__detail {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .switcher__name {
      font-size: 14px;
      font-weight: 600;
      line-height: 18px;
    }

    .switcher__detail {
      font-size: 13px;
      line-height: 18px;
      color: var(--color-slate);
    }

    .switcher__key {
      font-family: var(--font-code);
      font-size: 12px;
      line-height: 16px;
    }

    .switcher__chevron {
      color: var(--color-slate);
    }

    .switcher__menu {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      z-index: 3;
      display: flex;
      flex-direction: column;
      width: min(400px, calc(100vw - 32px));
      border: 1px solid var(--color-rule-strong);
      border-radius: var(--radius-card);
      overflow: hidden;
      background-color: var(--color-panel);
      box-shadow: 0 24px 48px -12px rgb(0 0 0 / 60%);
    }

    .switcher__search {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-inline: 16px;
      border-bottom: 1px solid var(--color-rule);
      color: var(--color-slate);
    }

    .switcher__input {
      flex-grow: 1;
      min-width: 0;
      padding: 13px 0;
      border: none;
      outline: none;
      background: none;
      font-size: 15px;
      line-height: 20px;
      color: var(--color-ink);

      &::placeholder {
        color: var(--color-slate);
        opacity: 1;
      }

      @media (max-width: 599px) {
        font-size: 16px;
      }
    }

    .switcher__head {
      display: flex;
      justify-content: space-between;
      padding: 12px 16px 6px;
      font-size: 13px;
      line-height: 18px;
      color: var(--color-slate);

      span:first-child {
        font-weight: 500;
      }
    }

    .switcher__list {
      display: flex;
      flex-direction: column;
      max-height: min(360px, 50vh);
      margin: 0;
      padding: 0 0 6px;
      overflow-y: auto;
      list-style: none;
    }

    .switcher__row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;

      &:hover,
      &:focus-visible {
        background-color: var(--color-raised);
      }

      &:focus-visible {
        outline-offset: -2px;
      }

      .switcher__name {
        line-height: 20px;
      }
    }

    .switcher__row--current {
      &,
      &:hover {
        background-color: var(--color-cobalt-soft);
      }
    }

    .switcher__match {
      background: none;
      color: var(--color-link);
    }

    .switcher__row-note {
      flex-shrink: 0;
      font-size: 13px;
      font-weight: 600;
      line-height: 18px;
      color: var(--color-link);
    }

    .switcher__empty {
      padding: 10px 16px;
      font-size: 14px;
      line-height: 20px;
      color: var(--color-slate);
    }

    .switcher__foot {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 13px 16px;
      border-top: 1px solid var(--color-rule);
      background-color: var(--color-wash);
    }

    .switcher__foot-link {
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;

      &:hover {
        color: var(--color-link);
      }
    }

    .switcher__foot-link--new {
      color: var(--color-link);

      &:hover {
        color: var(--color-ink);
      }
    }
  `,
  host: {
    '[class.switcher--open]': 'open()',
    '(document:click)': 'closeIfOutside($event)',
    '(keydown.escape)': 'closeAndFocus()',
  },
})
export class ProjectSwitcher {
  /** The project page you are on, opened in the project you pick. */
  readonly section = input('overview');

  protected readonly store = inject(ProjectsStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');

  protected readonly key = inject(CurrentProject).key;
  protected readonly open = signal(false);
  protected readonly query = signal('');

  /** The open project's name, or its key until the list loads. */
  protected readonly name = computed(() => this.store.current()?.name ?? this.key() ?? '');
  protected readonly initials = computed(() => projectInitials(this.name()));

  protected readonly matches = computed(() =>
    this.store.projects().filter((project) => matchesProject(project, this.query())),
  );
  protected readonly shown = computed(() => this.matches().slice(0, SWITCHER_LIMIT));

  protected toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.query.set('');
    this.open.set(true);
    // Counts change as you work, so read them again.
    this.store.reload();
  }

  protected close(): void {
    this.open.set(false);
  }

  protected closeAndFocus(): void {
    if (this.open()) {
      this.close();
      this.button().nativeElement.focus();
    }
  }

  protected closeIfOutside(event: Event): void {
    const target = event.target;
    if (this.open() && !(target instanceof Node && this.host.nativeElement.contains(target))) {
      this.close();
    }
  }

  /** Enter in the search box opens the first match. */
  protected openFirst(event: Event): void {
    event.preventDefault();
    const first = this.shown()[0];
    if (first) {
      this.close();
      void this.router.navigateByUrl(this.link(first.key));
    }
  }

  protected link(project: string): string {
    return projectPageUrl(project, this.section());
  }

  protected split(name: string) {
    return splitMatch(name, this.query().trim());
  }

  protected initialsOf(name: string): string {
    return projectInitials(name);
  }
}
