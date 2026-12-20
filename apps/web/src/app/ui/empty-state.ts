import { Component, input, output } from '@angular/core';
import { DOCS_URL } from '../links';
import { PixelAlien } from './pixel-alien';

/**
 * What a section shows before it has anything in it. The action stays disabled, marked
 * "coming soon", until the section sets `actionReady` and handles `action`.
 */
@Component({
  selector: 'app-empty-state',
  imports: [PixelAlien],
  template: `
    <app-pixel-alien class="empty-state__mark" [width]="40" />
    <h2 class="empty-state__heading">{{ heading() }}</h2>
    <p class="empty-state__body"><ng-content /></p>
    <div class="empty-state__actions">
      @if (actionReady()) {
        <button type="button" class="btn btn--primary" (click)="action.emit()">
          + {{ actionLabel() }}
        </button>
      } @else {
        <button type="button" class="btn btn--primary" disabled aria-describedby="empty-state-soon">
          + {{ actionLabel() }}
        </button>
        <span id="empty-state-soon" class="label text-accent">Coming soon</span>
      }
      <a class="label empty-state__docs" [href]="docsUrl" target="_blank" rel="noopener">
        {{ docsLabel() }} ↗
      </a>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 20px;
      padding: 56px 48px;
      border: 2px dashed var(--color-line);
    }

    .empty-state__mark {
      color: var(--color-primary);
      opacity: 0.5;
    }

    .empty-state__heading {
      font-family: var(--font-display);
      font-size: 14px;
      font-weight: 400;
      line-height: 20px;
      text-transform: uppercase;
    }

    .empty-state__body {
      max-width: 520px;
      font-size: 15px;
      line-height: 24px;
      color: var(--color-muted);
    }

    .empty-state__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px 24px;
      padding-top: 8px;
    }

    .label {
      text-transform: uppercase;
    }

    .empty-state__docs {
      font-size: 14px;
      letter-spacing: 0.06em;
      color: var(--color-text);

      &:hover {
        color: var(--color-primary);
      }
    }

    @media (max-width: 899px) {
      :host {
        padding: 40px 24px;
      }
    }
  `,
})
export class EmptyState {
  readonly heading = input.required<string>();
  /** What the disabled action would create, such as `New flag`. */
  readonly actionLabel = input.required<string>();
  /** Whether the action works yet. */
  readonly actionReady = input(false);
  /** What the docs link says. */
  readonly docsLabel = input('Read the docs');
  readonly action = output();

  protected readonly docsUrl = DOCS_URL;
}
