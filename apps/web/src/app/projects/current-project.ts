import { Injectable, InjectionToken, inject, signal } from '@angular/core';

/**
 * The project open when the app starts, before any route opens one. Null in the app,
 * which then starts with the remembered one; tests open the fake API's example project
 * with `provideFakeFlagsApi()`.
 */
export const INITIAL_PROJECT = new InjectionToken<string | null>('InitialProject', {
  providedIn: 'root',
  factory: () => null,
});

/**
 * Where the last project opened is remembered between visits: `localStorage`, or
 * nowhere when the browser refuses it.
 */
export const PROJECT_MEMORY = new InjectionToken<Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem'
> | null>('ProjectMemory', {
  providedIn: 'root',
  factory: () => {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      // Storage access can throw, for example with cookies blocked.
      return null;
    }
  },
});

const MEMORY_KEY = 'switchyard.project';

/**
 * Which project the admin is working in: the one in the URL under
 * `/projects/:project`, which `openProject` sets. It stays set on instance pages such as
 * Projects, so the sidebar still shows where you were, and is remembered so the next
 * visit opens it again.
 */
@Injectable({ providedIn: 'root' })
export class CurrentProject {
  private readonly memory = inject(PROJECT_MEMORY);

  // A visit starts where the last one left off, so the sidebar can offer that project
  // even on instance pages opened directly. A remembered project deleted since then
  // sends you to the list when you open it (see `openProject`).
  private readonly current = signal(inject(INITIAL_PROJECT) ?? this.remembered());

  /** The open project's key, or null before one is opened. */
  readonly key = this.current.asReadonly();

  open(key: string): void {
    this.current.set(key);
    try {
      this.memory?.setItem(MEMORY_KEY, key);
    } catch {
      // Remembering is a convenience; a full or blocked storage just skips it.
    }
  }

  /** Forgets a project that no longer exists, if it is the open or remembered one. */
  forget(key: string): void {
    if (this.current() === key) {
      this.current.set(null);
    }
    if (this.remembered() === key) {
      try {
        this.memory?.removeItem(MEMORY_KEY);
      } catch {
        // As in open().
      }
    }
  }

  /** The project opened last, on this visit or an earlier one. */
  remembered(): string | null {
    try {
      return this.memory?.getItem(MEMORY_KEY) ?? null;
    } catch {
      return null;
    }
  }
}
