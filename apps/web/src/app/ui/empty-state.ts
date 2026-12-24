import { Component, input, output } from '@angular/core';
import { DOCS_URL } from '../links';

/** One track splitting into seven, from cobalt at the bottom to coral at the top. */
const TRACKS = ['#3D59F5', '#5A50E6', '#7D4AD0', '#A04AB4', '#C4528F', '#E55E66', '#FF6B47'].map(
  (color, i) => ({
    color,
    path: `M60 212C190 212 220 ${198 - i * 26} 400 ${192 - i * 26}`,
  }),
);

/**
 * What a section shows before it has anything in it. The action stays disabled, marked
 * "coming soon", until the section sets `actionReady` and handles `action`.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <div class="empty-state__text">
      <h2 class="empty-state__heading">{{ heading() }}</h2>
      <p class="empty-state__body"><ng-content /></p>
      <div class="empty-state__actions">
        @if (actionReady()) {
          <button type="button" class="btn btn--primary" (click)="action.emit()">
            + {{ actionLabel() }}
          </button>
        } @else {
          <button
            type="button"
            class="btn btn--primary"
            disabled
            aria-describedby="empty-state-soon"
          >
            + {{ actionLabel() }}
          </button>
          <span id="empty-state-soon" class="empty-state__soon">Coming soon</span>
        }
        <a class="empty-state__docs" [href]="docsUrl" target="_blank" rel="noopener">
          {{ docsLabel() }} ↗
        </a>
      </div>
    </div>
    <svg
      class="empty-state__art"
      width="400"
      height="260"
      viewBox="0 0 400 260"
      fill="none"
      stroke-width="2"
      aria-hidden="true"
      focusable="false"
    >
      @for (track of tracks; track track.color) {
        <path [attr.d]="track.path" [attr.stroke]="track.color" opacity="0.85" />
      }
      <path d="M0 212H60" stroke="var(--color-cobalt)" />
    </svg>
  `,
  styles: `
    :host {
      display: flex;
      justify-content: space-between;
      margin-top: 8px;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-card);
      overflow: hidden;
      background-color: var(--color-wash);
    }

    .empty-state__text {
      display: flex;
      flex: 0 1 600px;
      flex-direction: column;
      gap: 12px;
      padding: 48px 0 48px 48px;
    }

    .empty-state__heading {
      font-size: 22px;
      font-weight: 600;
      line-height: 28px;
      letter-spacing: -0.02em;
    }

    .empty-state__body {
      font-size: 16px;
      line-height: 24px;
      color: var(--color-slate);
    }

    .empty-state__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px 24px;
      padding-top: 12px;
    }

    .empty-state__soon,
    .empty-state__docs {
      font-size: 15px;
      font-weight: 600;
      line-height: 20px;
    }

    .empty-state__soon {
      color: var(--color-caution);
    }

    .empty-state__docs {
      color: var(--color-link);

      &:hover {
        color: var(--color-ink);
      }
    }

    .empty-state__art {
      flex-shrink: 0;
      align-self: flex-end;
    }

    // Without room for the tracks beside the text, the text has the box to itself.
    @media (max-width: 1239px) {
      .empty-state__art {
        display: none;
      }

      .empty-state__text {
        padding-right: 48px;
      }
    }

    @media (max-width: 599px) {
      .empty-state__text {
        padding: 28px 20px;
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
  protected readonly tracks = TRACKS;
}
