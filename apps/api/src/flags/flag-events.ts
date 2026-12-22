import { Injectable } from '@nestjs/common';
import type { FlagDto } from '@jdevel/switchyard-common';
import { type Observable, Subject } from 'rxjs';

/** A flag taken out of one of its project's environments. */
export interface FlagRemoval {
  project: string;
  key: string;
  environment: string;
}

/** A change to the flags, in the order they were committed. */
export type FlagEvent =
  | { readonly kind: 'changed'; readonly project: string; readonly flag: FlagDto }
  | { readonly kind: 'removed'; readonly removal: FlagRemoval };

/**
 * Flags as they change, for the flag stream. In-process: a self-hosted instance runs
 * one API process. Several processes would need a shared channel such as Postgres
 * LISTEN/NOTIFY.
 */
@Injectable()
export class FlagEvents {
  private readonly events = new Subject<FlagEvent>();

  /**
   * Each flag after a change to it is committed, and each removal of a flag from an
   * environment, in one sequence so their order holds.
   */
  readonly events$: Observable<FlagEvent> = this.events.asObservable();

  publish(project: string, flag: FlagDto): void {
    this.events.next({ kind: 'changed', project, flag });
  }

  publishRemoval(removal: FlagRemoval): void {
    this.events.next({ kind: 'removed', removal });
  }
}
