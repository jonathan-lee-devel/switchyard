import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { ProjectDto } from '@jdevel/switchyard-common';
import { projectPageUrl } from '../navigation';
import { CurrentProject } from '../projects/current-project';
import { ProjectsStore, projectInitials } from '../projects/projects-store';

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
  imports: [FormsModule, RouterLink],
  template: `
    <span class="label switcher__label" id="switcher-label">Project</span>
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
        <span class="switcher__key">{{ key() }}</span>
      </span>
      <span class="switcher__chevron" aria-hidden="true">▾</span>
    </button>

    @if (open()) {
      <div id="switcher-menu" class="switcher__menu" role="dialog" aria-label="Switch project">
        <label class="switcher__search">
          <svg
            width="14"
            height="14"
            viewBox="0 0 7 7"
            shape-rendering="crispEdges"
            aria-hidden="true"
          >
            <path
              d="M1 0h3v1h-3zM0 1h1v3h-1zM4 1h1v3h-1zM1 4h3v1h-3zM4 4h1v1h-1zM5 5h1v1h-1zM6 6h1v1h-1z"
              fill="currentColor"
            />
          </svg>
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
          <span class="label">{{ query().trim() ? 'Matches' : 'Projects' }}</span>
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
                  <span class="switcher__key">
                    {{ project.key }} · {{ project.environments.length }} envs ·
                    {{ project.flagCount }} flags
                  </span>
                </span>
                <span class="label switcher__row-note">{{ current ? 'Current' : '' }}</span>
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
          <a class="label switcher__foot-link" routerLink="/projects" (click)="close()">
            All projects →
          </a>
          <a
            class="label switcher__foot-link text-primary"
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
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .switcher__label {
      padding-inline: 12px;
      color: var(--color-muted);
      text-transform: uppercase;
    }

    .switcher__button {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      padding: 10px 12px;
      border: 2px solid var(--color-line);
      background-color: var(--color-bg);
      color: var(--color-text);
      text-align: left;
      cursor: pointer;

      &:hover {
        border-color: var(--color-dim);
      }
    }

    .switcher__button--open {
      border-color: var(--color-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 25%, transparent);

      .switcher__chevron {
        color: var(--color-primary);
      }
    }

    .mark {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 28px;
      height: 28px;
      border: 2px solid var(--color-dim);
      font-family: var(--font-display);
      font-size: 9px;
      line-height: 12px;
      color: var(--color-text);
    }

    .mark--current {
      border-color: var(--color-accent);
      background-color: color-mix(in srgb, var(--color-accent) 14%, transparent);
      color: var(--color-accent);
    }

    .switcher__text {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      gap: 2px;
      min-width: 0;
    }

    .switcher__name {
      overflow: hidden;
      font-size: 14px;
      font-weight: 700;
      line-height: 18px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .switcher__key {
      overflow: hidden;
      font-size: 12px;
      line-height: 16px;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--color-muted);
    }

    .switcher__chevron {
      flex-shrink: 0;
      font-size: 14px;
      color: var(--color-muted);
    }

    .switcher__menu {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      z-index: 3;
      display: flex;
      flex-direction: column;
      width: min(428px, calc(100vw - 24px));
      border: 2px solid var(--color-line);
      background-color: var(--color-surface);
      box-shadow: 6px 6px 0 #000;
    }

    .switcher__search {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 16px;
      border-bottom: 2px solid var(--color-line);
      color: var(--color-primary);
    }

    .switcher__input {
      flex-grow: 1;
      min-width: 0;
      padding-block: 10px;
      border: none;
      outline: none;
      background: none;
      font: inherit;
      font-size: 14px;
      line-height: 18px;
      color: var(--color-text);

      &::placeholder {
        color: var(--color-placeholder);
      }
    }

    .switcher__head {
      display: flex;
      justify-content: space-between;
      padding: 14px 16px 8px;
      font-size: 12px;
      line-height: 16px;
      color: var(--color-muted);

      .label {
        text-transform: uppercase;
      }
    }

    .switcher__list {
      display: flex;
      flex-direction: column;
      max-height: 360px;
      margin: 0;
      padding: 0 0 8px;
      overflow-y: auto;
      list-style: none;
    }

    .switcher__row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;
      color: var(--color-text);

      &:hover,
      &:focus-visible {
        background-color: color-mix(in srgb, var(--color-text) 5%, transparent);
      }

      .mark {
        width: 24px;
        height: 24px;
        font-size: 8px;
        line-height: 10px;
      }
    }

    .switcher__row--current {
      background-color: color-mix(in srgb, var(--color-primary) 8%, transparent);
      box-shadow: inset 3px 0 0 var(--color-primary);

      .switcher__row-note {
        color: var(--color-primary);
      }
    }

    .switcher__match {
      background: none;
      color: var(--color-primary);
    }

    .switcher__row-note {
      flex-shrink: 0;
      width: 84px;
      text-align: right;
      text-transform: uppercase;
    }

    .switcher__empty {
      padding: 10px 16px;
      font-size: 13px;
      line-height: 18px;
      color: var(--color-muted);
    }

    .switcher__foot {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px;
      border-top: 2px solid var(--color-line);
    }

    .switcher__foot-link {
      text-transform: uppercase;
      color: var(--color-text);

      &:hover {
        color: var(--color-primary);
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
