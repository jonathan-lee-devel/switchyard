import { signal } from '@angular/core';
import type { FlagConfigDto, FlagSnapshotDto } from '@jdevel/switchyard-common';

/**
 * The flags of the SDK key's environment as a signal, as the stream reports them. A
 * snapshot replaces them all, so a flag removed while disconnected goes too; a `flag`
 * event replaces one, unless it is older than what is held; a removal drops one.
 */
export class FlagStore {
  private readonly configs = signal<ReadonlyMap<string, FlagConfigDto>>(new Map());
  private readonly loaded = signal(false);

  /** Every flag, by key. */
  readonly flags = this.configs.asReadonly();
  /** Whether a snapshot has arrived, so `flags` holds the environment's flags. */
  readonly ready = this.loaded.asReadonly();

  applySnapshot(snapshot: FlagSnapshotDto): void {
    this.configs.set(new Map(snapshot.flags.map((config) => [config.key, config])));
    this.loaded.set(true);
  }

  applyFlag(config: FlagConfigDto): void {
    const held = this.configs().get(config.key);
    if (held && Date.parse(held.updatedAt) > Date.parse(config.updatedAt)) {
      return;
    }
    this.configs.update((configs) => new Map(configs).set(config.key, config));
  }

  remove(key: string): void {
    if (!this.configs().has(key)) {
      return;
    }
    this.configs.update((configs) => {
      const next = new Map(configs);
      next.delete(key);
      return next;
    });
  }
}
