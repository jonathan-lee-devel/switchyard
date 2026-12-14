import { Injectable } from '@nestjs/common';
import type { FlagDto } from '@switchyard/common';
import { type Observable, Subject } from 'rxjs';

/**
 * Flags as they change, for the flag stream. In-process: a self-hosted instance runs
 * one API process. Several processes would need a shared channel such as Postgres
 * LISTEN/NOTIFY.
 */
@Injectable()
export class FlagEvents {
  private readonly changes = new Subject<FlagDto>();

  /** Each flag after a change to it is committed. */
  readonly changes$: Observable<FlagDto> = this.changes.asObservable();

  publish(flag: FlagDto): void {
    this.changes.next(flag);
  }
}
