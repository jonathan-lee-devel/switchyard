import type { Switchyard } from '@jdevel/switchyard-angular-client-sdk';

// Typed flags, declared against the published package as an app would.
declare module '@jdevel/switchyard-angular-client-sdk' {
  interface SwitchyardFlags {
    'dark-mode': boolean;
    'cta-copy': 'control' | 'ship-it';
  }
}

/** Never called: the build fails if typed flags stop working through the published types. */
export function typedFlagChecks(sy: Switchyard): void {
  // @ts-expect-error A key the app did not declare.
  sy.flag('dark-mood');
  // @ts-expect-error A variant flag is not read with flag().
  sy.flag('cta-copy');
  // @ts-expect-error A value the flag does not serve.
  sy.variant('cta-copy', 'nope');
}
