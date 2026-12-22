import { type EnvironmentProviders, Injectable, makeEnvironmentProviders } from '@angular/core';
import {
  type EvaluationContext,
  type FlagConfigDto,
  type FlagSnapshotDto,
  FlagType,
  type FlagValue,
} from '@jdevel/switchyard-common';
import { SWITCHYARD_CONFIG } from './config';
import { type FlagSource, SWITCHYARD_SOURCE } from './flag-source';
import type { FlagStreamHandlers, SwitchyardStatus } from './flag-stream';
import { Switchyard } from './switchyard';

/**
 * Flags for a test, by key: a value served to everyone (`true`, `'variant-b'`), or a
 * whole `FlagConfigDto` to test a rollout, A/B test or targeting rules.
 */
export type TestFlags = Readonly<Record<string, FlagValue | FlagConfigDto>>;

/** A key that passes `provideSwitchyard()`'s check; it is never sent anywhere. */
const TEST_SDK_KEY = `sysdk_0000000000000000_${'0'.repeat(43)}`;

/**
 * Sets and changes flags from a test, as the API would. Inject it after
 * `provideSwitchyardTesting()`:
 *
 * ```ts
 * TestBed.inject(SwitchyardTestingController).set('dark-mode', false);
 * ```
 */
@Injectable()
export class SwitchyardTestingController implements FlagSource {
  private handlers: FlagStreamHandlers | null = null;
  private flags = new Map<string, FlagConfigDto>();
  /** Each change is newer than the last, so the SDK takes every one. */
  private version = 0;

  connect(handlers: FlagStreamHandlers): () => void {
    this.handlers = handlers;
    handlers.status('connecting');
    handlers.snapshot(this.snapshot());
    handlers.status('live');
    return () => {
      this.handlers = null;
    };
  }

  /** Replaces every flag, as a fresh snapshot does. */
  setAll(flags: TestFlags): void {
    this.flags = new Map(
      Object.entries(flags).map(([key, flag]) => [key, this.toConfig(key, flag)]),
    );
    this.handlers?.snapshot(this.snapshot());
  }

  /** Adds or changes one flag, as a `flag` event does. */
  set(key: string, flag: FlagValue | FlagConfigDto): void {
    const config = this.toConfig(key, flag);
    this.flags.set(key, config);
    this.handlers?.flag(config);
  }

  /** Takes a flag out of the environment, as a `flag-removed` event does. */
  remove(key: string): void {
    this.flags.delete(key);
    this.handlers?.removed({ key });
  }

  /** Moves the connection's status, such as to `unauthorized` or `reconnecting`. */
  setStatus(status: SwitchyardStatus): void {
    this.handlers?.status(status);
  }

  private snapshot(): FlagSnapshotDto {
    return { project: 'test', environment: 'test', flags: [...this.flags.values()] };
  }

  private toConfig(key: string, flag: FlagValue | FlagConfigDto): FlagConfigDto {
    const updatedAt = new Date(++this.version).toISOString();
    if (typeof flag === 'object') {
      return { ...flag, key, updatedAt };
    }
    return {
      key,
      type: typeof flag === 'boolean' ? FlagType.Boolean : FlagType.Variants,
      values: typeof flag === 'boolean' ? [false, true] : [flag],
      enabled: true,
      killed: false,
      strategy: { kind: 'everyone', serve: flag },
      updatedAt,
    };
  }
}

/**
 * Provides `Switchyard` for a test, with `flags` loaded from the start and no network:
 *
 * ```ts
 * TestBed.configureTestingModule({
 *   providers: [provideSwitchyardTesting({ 'new-checkout-flow': true, 'cta-copy': 'b' })],
 * });
 * ```
 *
 * Change them during the test with `SwitchyardTestingController`.
 */
export function provideSwitchyardTesting(
  flags: TestFlags = {},
  options: { readonly context?: EvaluationContext } = {},
): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: SWITCHYARD_CONFIG, useValue: { sdkKey: TEST_SDK_KEY, context: options.context } },
    {
      provide: SwitchyardTestingController,
      useFactory: () => {
        const controller = new SwitchyardTestingController();
        controller.setAll(flags);
        return controller;
      },
    },
    { provide: SWITCHYARD_SOURCE, useExisting: SwitchyardTestingController },
    Switchyard,
  ]);
}
