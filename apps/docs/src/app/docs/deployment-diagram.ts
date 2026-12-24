import { NgTemplateOutlet } from '@angular/common';
import { Component } from '@angular/core';

/**
 * How a self-hosted instance fits together: apps and admins reach the containers through an
 * HTTPS proxy. It runs across the page, or down it where there isn't the room.
 */
@Component({
  selector: 'app-deployment-diagram',
  imports: [NgTemplateOutlet],
  template: `
    <figure class="diagram">
      <figcaption class="visually-hidden">
        How requests reach an instance, from your apps to Postgres
      </figcaption>
      <div class="flow">
        <div class="node node--clients">
          <span class="node__name">Your apps</span>
          <span class="node__people">and your team</span>
        </div>
        <ng-container [ngTemplateOutlet]="arrow" />
        <div class="node">
          <span class="node__name">HTTPS proxy</span>
          <span class="node__port">:443</span>
        </div>
        <ng-container [ngTemplateOutlet]="arrow" />
        <div class="docker">
          <p class="docker__label">Docker</p>
          <div class="docker__containers">
            <div class="node node--container">
              <span class="node__name">Admin portal</span>
              <span class="node__port">nginx :8080</span>
            </div>
            <ng-container [ngTemplateOutlet]="arrow" />
            <div class="node node--container">
              <span class="node__name">API</span>
              <span class="node__port">Node :3000</span>
            </div>
            <ng-container [ngTemplateOutlet]="arrow" />
            <div class="node node--container">
              <span class="node__name">Postgres</span>
              <span class="node__port">:5432</span>
            </div>
          </div>
        </div>
      </div>
    </figure>

    <ng-template #arrow>
      <svg class="arrow" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M1 12H22M17.5 7.5L22 12L17.5 16.5" />
      </svg>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .diagram {
      margin: 0;
      padding: 20px;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-card);
      background-color: var(--color-wash);
    }

    .flow,
    .docker__containers {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .node {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      padding-inline: 31px;
      line-height: 20px;
    }

    .node--clients {
      justify-content: flex-start;
      gap: 4px;
    }

    .node--container {
      padding: 12px 14px;
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-control);
      background-color: var(--color-panel);
    }

    .node__name {
      font-size: 15px;
      font-weight: 600;
    }

    .node__people {
      font-size: 15px;
      color: var(--color-slate);
    }

    .node__port {
      font-family: var(--font-code);
      font-size: 13px;
      color: var(--color-slate);
    }

    .docker {
      padding: 12px 15px 16px;
      border: 1px dashed var(--color-rule-strong);
      border-radius: var(--radius-card);
    }

    .docker__label {
      padding: 0 0 8px 15px;
      font-size: 14px;
      font-weight: 600;
      line-height: 20px;
      color: var(--color-link);
    }

    /* Pointing down, under the first letters of the names. */
    .arrow {
      flex-shrink: 0;
      margin-left: 25px;
      rotate: 90deg;
      fill: none;
      stroke: var(--color-slate);
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .docker .arrow {
      margin-left: 9px;
    }

    @container (min-width: 820px) {
      .diagram {
        padding: 24px;
      }

      .flow,
      .docker__containers {
        flex-direction: row;
        align-items: center;
      }

      .flow {
        gap: 10px;
      }

      .arrow,
      .docker .arrow {
        margin-left: 0;
        rotate: none;
      }

      /* Level with the containers, which sit below Docker's label. */
      .flow > .node,
      .flow > .arrow {
        position: relative;
        top: 14px;
      }

      .node {
        flex: 0 0 104px;
        flex-direction: column;
        gap: 2px;
        padding-inline: 0;
      }

      .node--container {
        flex: 1 1 0;
        padding-inline: 14px;
      }

      .node__people {
        font-size: 14px;
      }

      .docker {
        flex: 1 1 0;
        padding-inline: 16px;
      }

      .docker__label {
        padding: 0 0 12px;
      }
    }
  `,
})
export class DeploymentDiagram {}
