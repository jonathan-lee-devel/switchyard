import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from './icon';
import { OptionMenu, optionForKey, optionId } from './option-menu';

let nextId = 0;

/** `values` with `draft` added when it is new and not blank. */
export function withValue(values: readonly string[], draft: string): string[] {
  const value = draft.trim();
  return value && !values.includes(value) ? [...values, value] : [...values];
}

/**
 * A field that holds several values as chips: type one, then Enter or a comma. Given
 * `suggestions`, it lists them below while in use, to pick from or type past.
 */
@Component({
  selector: 'app-chips-input',
  imports: [FormsModule, Icon, OptionMenu],
  template: `
    @for (value of values(); track value; let i = $index) {
      <span class="dialog-chip">
        <span class="chip__text">{{ value }}</span>
        <button
          type="button"
          class="dialog-chip__remove"
          [attr.aria-label]="'Remove ' + value"
          (click)="remove(i)"
        >
          <app-icon name="close" [size]="12" />
        </button>
      </span>
    }
    <input
      #field
      class="chips__draft"
      autocomplete="off"
      spellcheck="false"
      [placeholder]="values().length ? '' : 'type, then Enter'"
      [attr.aria-label]="label()"
      [attr.role]="suggestions().length ? 'combobox' : null"
      [attr.aria-autocomplete]="suggestions().length ? 'list' : null"
      [attr.aria-expanded]="suggestions().length ? menuOpen() : null"
      [attr.aria-controls]="menuOpen() && options().length ? menuId : null"
      [attr.aria-activedescendant]="menuOpen() ? activeId() : null"
      [style.min-width]="draftWidth()"
      [ngModel]="draft()"
      (ngModelChange)="type($event)"
      (focus)="open.set(true)"
      (click)="open.set(true)"
      (keydown)="onKeydown($event)"
    />
    @if (menuOpen()) {
      <app-option-menu
        [anchor]="host"
        [menuId]="menuId"
        [label]="label()"
        [options]="options()"
        [selected]="values()"
        [multiple]="true"
        [(active)]="active"
        (picked)="toggle($event)"
      >
        Or type another, then Enter
      </app-option-menu>
    }
  `,
  styles: `
    // Looks like one input holding chips; the real input is the last thing in it.
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      min-height: 40px;
      padding: 6px;
      cursor: text;
    }

    :host:focus-within {
      border-color: var(--color-link);
      box-shadow: var(--ring-focus);
    }

    .dialog-chip {
      max-width: 100%;
      cursor: default;
    }

    .chip__text {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .chips__draft {
      flex: 1 1 0;
      padding: 3px 5px;
      border: none;
      outline: none;
      background: none;
      font-family: var(--font-code);
      font-size: 13px;
      line-height: 20px;

      &::placeholder {
        font-family: var(--font-sans);
        font-size: 14px;
        color: var(--color-slate);
        opacity: 1;
      }

      @media (max-width: 759px) {
        font-size: 16px;
      }
    }
  `,
  host: {
    class: 'input',
    '(mousedown)': 'focusField($event)',
    '(focusout)': 'closeIfLeft($event)',
  },
})
export class ChipsInput {
  readonly label = input.required<string>();
  readonly suggestions = input<readonly string[]>([]);
  readonly values = model.required<readonly string[]>();
  /** What is typed and not yet a chip. Forms count it in with `withValue` when they save. */
  readonly draft = model('');

  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly menuId = `chips-menu-${nextId++}`;
  protected readonly open = signal(false);
  protected readonly active = signal<string | null>(null);
  protected readonly menuOpen = computed(() => this.open() && this.suggestions().length > 0);

  /** The suggestions that contain what is typed. */
  protected readonly options = computed(() => {
    const typed = this.draft().trim().toLowerCase();
    return this.suggestions()
      .filter((value) => value.toLowerCase().includes(typed))
      .map((value) => ({ value }));
  });
  protected readonly activeId = computed(() =>
    optionId(this.menuId, this.options(), this.active()),
  );

  /**
   * Room for what is typed, so the input drops to a new line only once it needs one. The
   * hint shown while there are no chips has the whole box.
   */
  protected readonly draftWidth = computed(
    () => `min(100%, calc(${this.draft().length}ch + 12px))`,
  );

  protected type(draft: string): void {
    this.draft.set(draft);
    this.active.set(null);
    this.open.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      const active = this.menuOpen() && this.activeId() ? this.active() : null;
      if (active !== null && event.key === 'Enter') {
        this.toggle(active);
      } else {
        this.values.set(withValue(this.values(), this.draft()));
        this.draft.set('');
      }
    } else if (event.key === 'Backspace' && !this.draft() && this.values().length > 0) {
      this.values.set(this.values().slice(0, -1));
    } else if (event.key === 'Escape' && this.menuOpen()) {
      // Closes the menu, and not the dialog around it.
      event.stopPropagation();
      this.open.set(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.set(
        this.menuOpen() ? (optionForKey(event.key, this.options(), this.active()) ?? null) : null,
      );
      this.open.set(true);
    }
  }

  /** Picks a suggestion, or takes it out when it is in already. */
  protected toggle(value: string): void {
    this.values.set(
      this.values().includes(value)
        ? this.values().filter((candidate) => candidate !== value)
        : [...this.values(), value],
    );
    this.draft.set('');
  }

  protected remove(index: number): void {
    this.values.set(this.values().filter((_, i) => i !== index));
  }

  /** Pressing the box around the input goes to the input, as it would in a plain one. */
  protected focusField(event: Event): void {
    if (event.target === this.host) {
      event.preventDefault();
      this.field().nativeElement.focus();
    }
  }

  protected closeIfLeft(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof Node && this.host.contains(event.relatedTarget))) {
      this.open.set(false);
      this.active.set(null);
    }
  }
}
