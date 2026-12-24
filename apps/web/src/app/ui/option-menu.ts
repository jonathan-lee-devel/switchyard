import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  type OnInit,
  afterEveryRender,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { Icon } from './icon';

/** One choice in an `OptionMenu`. */
export interface MenuOption {
  readonly value: string;
  /** A line under the value that says what it is. */
  readonly detail?: string;
}

/** The space between the menu and its anchor, and the least it leaves to the window's edge. */
const GAP = 6;
const EDGE = 16;
/** With less room than this under the anchor, the menu opens above if there is more there. */
const ROOM = 240;

/** Where the menu sits in the window, in pixels. */
interface Placement {
  readonly left: number;
  readonly width: number;
  /** The menu hangs from `top`, or stands on `bottom` when it opens above. */
  readonly top: number | null;
  readonly bottom: number | null;
  readonly maxHeight: number;
}

function samePlacement(a: Placement | null, b: Placement | null): boolean {
  return (
    a?.left === b?.left &&
    a?.width === b?.width &&
    a?.top === b?.top &&
    a?.bottom === b?.bottom &&
    a?.maxHeight === b?.maxHeight
  );
}

/** The id of a menu's option, for the anchor's `aria-activedescendant`. */
export function optionId(menuId: string, options: readonly MenuOption[], active: string | null) {
  const index = options.findIndex((option) => option.value === active);
  return index < 0 ? null : `${menuId}-${index}`;
}

/**
 * The option an arrow key, Home or End moves to from `active`, wrapping at the ends, or
 * undefined for any other key.
 */
export function optionForKey(
  key: string,
  options: readonly MenuOption[],
  active: string | null,
): string | null | undefined {
  const last = options.length - 1;
  const index = options.findIndex((option) => option.value === active);
  switch (key) {
    case 'ArrowDown':
      return options[index >= last ? 0 : index + 1]?.value ?? null;
    case 'ArrowUp':
      return options[index <= 0 ? last : index - 1]?.value ?? null;
    case 'Home':
      return options[0]?.value ?? null;
    case 'End':
      return options[last]?.value ?? null;
    default:
      return undefined;
  }
}

/**
 * A list of options under the control `anchor`, with a projected footer. Focus stays on the
 * control, which handles the keys (`optionForKey`) and names the active option to screen
 * readers (`optionId`); render the menu inside the same component, only while it is open.
 *
 * It is fixed to the window and follows its anchor, so a dialog that scrolls or clips its
 * content does not cut it off.
 */
@Component({
  selector: 'app-option-menu',
  imports: [Icon],
  template: `
    @if (options().length > 0) {
      <ul
        class="options"
        role="listbox"
        [id]="menuId()"
        [attr.aria-label]="label()"
        [attr.aria-multiselectable]="multiple() ? true : null"
      >
        @for (option of options(); track option.value; let i = $index) {
          @let chosen = selected().includes(option.value);
          <!-- Keys are the control's, as it keeps the focus. -->
          <li
            class="option"
            role="option"
            [id]="menuId() + '-' + i"
            [class.option--active]="option.value === active()"
            [attr.aria-selected]="chosen"
            (mousemove)="active.set(option.value)"
            (click)="picked.emit(option.value)"
          >
            <span class="option__text">
              <span class="option__value">{{ option.value }}</span>
              @if (option.detail) {
                <span class="option__detail">{{ option.detail }}</span>
              }
            </span>
            @if (chosen) {
              <app-icon class="option__check" name="check" [weight]="2" />
            }
          </li>
        }
      </ul>
    }
    <div class="footer"><ng-content /></div>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 1;
      display: flex;
      flex-direction: column;
      border: 1px solid var(--color-rule-strong);
      border-radius: var(--radius-card);
      overflow: hidden;
      background-color: var(--color-raised);
      box-shadow: 0 20px 40px -8px rgb(0 0 0 / 60%);
      cursor: default;
    }

    .options {
      position: relative;
      flex: 0 1 auto;
      min-height: 0;
      max-height: 320px;
      margin: 0;
      padding: 6px;
      overflow-y: auto;
      list-style: none;
    }

    .option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 36px;
      padding: 7px 10px;
      border-radius: var(--radius-control);
      cursor: pointer;
    }

    .option--active {
      background-color: var(--color-cobalt-soft);
    }

    .option__text {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .option__value {
      font-family: var(--font-code);
      font-size: 14px;
      font-variant-ligatures: none;
      line-height: 20px;
      color: var(--color-ink);
    }

    .option__detail {
      font-family: var(--font-sans);
      font-size: 13px;
      line-height: 18px;
      color: var(--color-slate);
    }

    .option__check {
      color: var(--color-link);
    }

    .footer {
      display: flex;
      flex-shrink: 0;
      justify-content: space-between;
      gap: 16px;
      padding: 10px 16px;
      background-color: var(--color-panel);
      font-family: var(--font-sans);
      font-size: 13px;
      line-height: 18px;
      color: var(--color-slate);

      .options + & {
        border-top: 1px solid var(--color-rule-strong);
      }
    }
  `,
  host: {
    '[style.left.px]': 'placement()?.left',
    '[style.width.px]': 'placement()?.width',
    '[style.top.px]': 'placement()?.top',
    '[style.bottom.px]': 'placement()?.bottom',
    '[style.max-height.px]': 'placement()?.maxHeight',
    // Pressing an option would take the focus from the control. Links still open.
    '(mousedown)': '$event.preventDefault()',
    '(window:resize)': 'place()',
  },
})
export class OptionMenu implements OnInit {
  readonly anchor = input.required<HTMLElement>();
  /** The listbox's id, for the control's `aria-controls`. */
  readonly menuId = input.required<string>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly MenuOption[]>();
  /** The values chosen now, each with a check. */
  readonly selected = input<readonly string[]>([]);
  /** Whether several can be chosen at once. */
  readonly multiple = input(false);
  /** How wide the menu is in pixels, or null for as wide as its anchor. */
  readonly width = input<number | null>(null);
  /** The option the keyboard is on. */
  readonly active = model<string | null>(null);
  readonly picked = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly placement = signal<Placement | null>(null, { equal: samePlacement });
  private shownActive: string | null = null;

  constructor() {
    // Capturing hears every scroll, the dialog's own included.
    const document = inject(DOCUMENT);
    const place = () => this.place();
    document.addEventListener('scroll', place, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('scroll', place, { capture: true }),
    );
    // The anchor can move or grow with what it holds.
    afterEveryRender(() => {
      this.place();
      this.showActive();
    });
  }

  ngOnInit(): void {
    this.place();
  }

  protected place(): void {
    const window = this.host.ownerDocument.defaultView;
    if (!window) {
      return;
    }
    const anchor = this.anchor().getBoundingClientRect();
    const width = Math.min(this.width() ?? anchor.width, window.innerWidth - 2 * EDGE);
    const below = window.innerHeight - anchor.bottom - GAP - EDGE;
    const above = anchor.top - GAP - EDGE;
    const up = below < ROOM && above > below;
    this.placement.set({
      left: Math.max(EDGE, Math.min(anchor.left, window.innerWidth - EDGE - width)),
      width,
      top: up ? null : anchor.bottom + GAP,
      bottom: up ? window.innerHeight - anchor.top + GAP : null,
      maxHeight: Math.max(up ? above : below, 0),
    });
  }

  /** Scrolls the list, and only the list, to the active option when it changes. */
  private showActive(): void {
    if (this.active() === this.shownActive) {
      return;
    }
    this.shownActive = this.active();
    const list = this.host.querySelector<HTMLElement>('.options');
    const option = this.host.querySelector<HTMLElement>('.option--active');
    if (!list || !option) {
      return;
    }
    const bottom = option.offsetTop + option.offsetHeight;
    if (option.offsetTop < list.scrollTop) {
      list.scrollTop = option.offsetTop;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }
}
