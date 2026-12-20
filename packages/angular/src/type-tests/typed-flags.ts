// Compile-time checks of typed flags (`tsc -p tsconfig.type-test.json`, run by
// `typecheck`). They sit apart from the specs because declaring flags applies to
// everything compiled with them.
import type { Signal } from '@angular/core';
import { expectTypeOf } from 'vitest';
import type { Switchyard } from '../lib/switchyard';

declare module '../lib/typed-flags' {
  interface SwitchyardFlags {
    'new-checkout-flow': boolean;
    'dark-mode': boolean;
    'cta-copy': 'control' | 'short' | 'long';
  }
}

declare const sy: Switchyard;

expectTypeOf(sy.flag('new-checkout-flow')).toEqualTypeOf<Signal<boolean>>();
expectTypeOf(sy.flag('dark-mode', true)).toEqualTypeOf<Signal<boolean>>();
expectTypeOf(sy.variant('cta-copy')).toEqualTypeOf<
  Signal<'control' | 'short' | 'long' | undefined>
>();
expectTypeOf(sy.variant('cta-copy', 'control')).toEqualTypeOf<
  Signal<'control' | 'short' | 'long'>
>();
expectTypeOf<Parameters<Switchyard['evaluation']>[0]>().toEqualTypeOf<
  'new-checkout-flow' | 'dark-mode' | 'cta-copy'
>();

// @ts-expect-error A variant flag is not read with flag().
sy.flag('cta-copy');
// @ts-expect-error A key the app did not declare.
sy.flag('dark-mood');
// @ts-expect-error A boolean flag is not read with variant().
sy.variant('dark-mode');
// @ts-expect-error A value the flag does not serve.
sy.variant('cta-copy', 'medium');
