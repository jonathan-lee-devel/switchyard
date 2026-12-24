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
import { projectPageUrl } from '../../../navigation';
import { CurrentProject } from '../../../projects/current-project';
import { OptionMenu, optionForKey, optionId } from '../../../ui/option-menu';
import { UserAttributesStore } from '../../../user-attributes/user-attributes-store';

const MENU_WIDTH = 360;
let nextId = 0;

/**
 * Picks one of the project's user attributes. It works as a select does, but says what
 * each attribute is, and links to the page that manages them, in a new tab so the rules
 * being written stay open.
 */
@Component({
  selector: 'app-attribute-picker',
  imports: [OptionMenu],
  template: `
    <button
      #button
      type="button"
      class="select input--code picker"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() && options().length ? menuId : null"
      [attr.aria-activedescendant]="open() ? activeId() : null"
      [attr.aria-invalid]="invalid()"
      [class.picker--empty]="!attribute()"
      (click)="toggle()"
      (keydown)="onKeydown($event)"
    >
      {{ attribute() || 'attribute' }}
    </button>
    @if (open()) {
      <app-option-menu
        [anchor]="button"
        [menuId]="menuId"
        [label]="label()"
        [options]="options()"
        [selected]="attribute() ? [attribute()] : []"
        [width]="menuWidth"
        [(active)]="active"
        (picked)="pick($event)"
      >
        <span>{{ note() }}</span>
        <a class="picker__manage" target="_blank" [href]="manageUrl()">Manage attributes ↗</a>
      </app-option-menu>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .picker {
      display: block;
      overflow: hidden;
      text-align: left;
      white-space: nowrap;
    }

    .picker--empty {
      color: var(--color-slate);
    }

    .picker__manage {
      flex-shrink: 0;
      font-weight: 600;
      color: var(--color-link);

      &:hover {
        color: var(--color-ink);
      }
    }
  `,
  host: {
    '(focusout)': 'closeIfLeft($event)',
    '(keydown.escape)': 'onEscape($event)',
  },
})
export class AttributePicker {
  readonly attribute = model.required<string>();
  readonly label = input.required<string>();
  readonly invalid = input(false);

  private readonly store = inject(UserAttributesStore);
  private readonly project = inject(CurrentProject).key;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');

  protected readonly menuWidth = MENU_WIDTH;
  protected readonly menuId = `attribute-menu-${nextId++}`;
  protected readonly open = signal(false);
  protected readonly active = signal<string | null>(null);

  protected readonly options = computed(() =>
    this.store.attributes().map((attr) => ({ value: attr.name, detail: attr.description })),
  );
  protected readonly activeId = computed(() =>
    optionId(this.menuId, this.options(), this.active()),
  );

  protected readonly note = computed(() => {
    if (this.store.status() === 'error') {
      return this.store.loadError();
    }
    if (this.store.status() === 'loading') {
      return 'Loading…';
    }
    return this.options().length ? 'Not listed?' : 'No attributes yet.';
  });

  protected readonly manageUrl = computed(() =>
    projectPageUrl(this.project() ?? '', 'user-attributes'),
  );

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    // Safari leaves a button it presses without the focus.
    this.button().nativeElement.focus();
    this.show();
  }

  protected pick(name: string): void {
    this.attribute.set(name);
    this.open.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.open()) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.show();
      }
      return;
    }
    const active = this.active();
    const moved = optionForKey(event.key, this.options(), active);
    if (moved !== undefined) {
      event.preventDefault();
      this.active.set(moved);
    } else if (event.key === 'Enter' || event.key === ' ') {
      // Without this the key would press the button too.
      event.preventDefault();
      if (active !== null && this.activeId()) {
        this.pick(active);
      }
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.typeAhead(event.key);
    }
  }

  /** Closes the menu, and not the dialog around it. */
  protected onEscape(event: Event): void {
    if (this.open()) {
      event.stopPropagation();
      this.open.set(false);
      this.button().nativeElement.focus();
    }
  }

  protected closeIfLeft(event: FocusEvent): void {
    if (!(event.relatedTarget instanceof Node && this.host.contains(event.relatedTarget))) {
      this.open.set(false);
    }
  }

  private show(): void {
    this.active.set(this.attribute() || null);
    this.open.set(true);
    this.store.reload();
  }

  /** A letter moves to the next attribute that starts with it. */
  private typeAhead(letter: string): void {
    const names = this.store.names();
    const from = names.indexOf(this.active() ?? '') + 1;
    const next = [...names.slice(from), ...names.slice(0, from)].find((name) =>
      name.toLowerCase().startsWith(letter.toLowerCase()),
    );
    if (next !== undefined) {
      this.active.set(next);
    }
  }
}
