/**
 * The app's flags, for typed keys and values. Declare them once, anywhere in the app:
 *
 * ```ts
 * declare module '@jdevel/switchyard-angular-client-sdk' {
 *   interface SwitchyardFlags {
 *     'new-checkout-flow': boolean;
 *     'cta-copy': 'control' | 'short' | 'long';
 *   }
 * }
 * ```
 *
 * Then `flag()` takes only the boolean flags' keys, `variant()` only the variant flags',
 * and `variant('cta-copy')` is a `Signal<'control' | 'short' | 'long' | undefined>`.
 * The types are a promise the app makes, not a check: a value the admin adds later
 * reaches the app before its types do. Without any declared, every key is a string.
 */
// An interface, not a type, so that apps can add to it.
export interface SwitchyardFlags {}

type Declared = Extract<keyof SwitchyardFlags, string>;
type Untyped = [Declared] extends [never] ? true : false;

/** A flag's key: a declared one, or any string when the app declares none. */
export type FlagKey = Untyped extends true ? string : Declared;

/** The key of a boolean flag. */
export type BooleanFlagKey = Untyped extends true
  ? string
  : { [K in Declared]: SwitchyardFlags[K] extends boolean ? K : never }[Declared];

/** The key of a variant flag. */
export type VariantFlagKey = Untyped extends true
  ? string
  : { [K in Declared]: SwitchyardFlags[K] extends string ? K : never }[Declared];

/** The values a variant flag `K` serves. */
export type VariantValue<K extends string> = K extends Declared
  ? SwitchyardFlags[K] extends string
    ? SwitchyardFlags[K]
    : never
  : string;
