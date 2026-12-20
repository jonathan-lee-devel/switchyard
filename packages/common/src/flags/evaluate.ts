import {
  type FlagConfigDto,
  type FlagValue,
  TargetingOperator,
  type TargetingRuleDto,
  offValue,
} from './flag.dto.js';
import { rolloutProgress } from './rollout.js';

/**
 * Who a flag is evaluated for: the attributes targeting rules compare and rollouts and
 * A/B tests bucket by, such as `{ userId: '42', plan: 'pro' }`. Values compare as
 * strings; a missing, null or undefined attribute is absent.
 */
export type EvaluationContext = Readonly<
  Record<string, string | number | boolean | null | undefined>
>;

/** Why a flag served what it did. */
export type EvaluationReason =
  /** The flag is off in the environment. */
  | { readonly kind: 'off' }
  /** The kill switch is pulled. */
  | { readonly kind: 'killed' }
  | { readonly kind: 'everyone' }
  /** The user's bucket is in the rollout's live percentage, or not. */
  | { readonly kind: 'rollout'; readonly included: boolean }
  /** The A/B test variant the user's bucket falls in, by index. */
  | { readonly kind: 'ab-test'; readonly variant: number }
  /** The A/B test starts later; until then everyone gets the off value. */
  | { readonly kind: 'ab-test-pending' }
  /** The first targeting rule that matched, by index, or null for the fallthrough. */
  | { readonly kind: 'targeting'; readonly rule: number | null }
  /** The user lacks the attribute a rollout or A/B test buckets by: the off value. */
  | { readonly kind: 'missing-attribute'; readonly attribute: string };

export interface Evaluation {
  readonly value: FlagValue;
  readonly reason: EvaluationReason;
}

/** How many buckets users are spread over: percentages and weights are whole numbers of 100. */
export const BUCKETS = 10_000;

/**
 * What `config` serves to `context` at `now` (epoch ms). Every SDK must give the same
 * answer for the same inputs, so this is the reference: off and killed flags serve their
 * off value; rollouts and A/B tests place a user with `bucket`; targeting rules run in
 * order, the first match winning.
 */
export function evaluate(
  config: FlagConfigDto,
  context: EvaluationContext,
  now: number,
): Evaluation {
  const off = offValue(config);
  if (!config.enabled) {
    return { value: off, reason: { kind: 'off' } };
  }
  if (config.killed) {
    return { value: off, reason: { kind: 'killed' } };
  }
  const strategy = config.strategy;
  switch (strategy.kind) {
    case 'everyone':
      return { value: strategy.serve, reason: { kind: 'everyone' } };
    case 'rollout': {
      const subject = attribute(context, strategy.bucketBy);
      if (subject === null) {
        return { value: off, reason: { kind: 'missing-attribute', attribute: strategy.bucketBy } };
      }
      const { percentage } = rolloutProgress(strategy, now);
      const included = bucket(config.key, strategy.kind, subject) < percentage * (BUCKETS / 100);
      return { value: included ? strategy.serve : off, reason: { kind: 'rollout', included } };
    }
    case 'ab-test': {
      if (now < Date.parse(strategy.startedAt)) {
        return { value: off, reason: { kind: 'ab-test-pending' } };
      }
      const subject = attribute(context, strategy.bucketBy);
      if (subject === null) {
        return { value: off, reason: { kind: 'missing-attribute', attribute: strategy.bucketBy } };
      }
      const variant = pickVariant(
        strategy.variants.map((candidate) => candidate.weight),
        bucket(config.key, strategy.kind, subject),
      );
      const picked = strategy.variants[variant];
      return picked
        ? { value: picked.value, reason: { kind: 'ab-test', variant } }
        : // Weights add up to 100, so only a malformed test gets here.
          { value: off, reason: { kind: 'ab-test', variant: -1 } };
    }
    default: {
      const rule = strategy.rules.findIndex((candidate) => matches(candidate, context));
      const matched = strategy.rules[rule];
      return matched
        ? { value: matched.serve, reason: { kind: 'targeting', rule } }
        : { value: strategy.fallthrough, reason: { kind: 'targeting', rule: null } };
    }
  }
}

/**
 * The next time (epoch ms) after `now` that `config` may serve someone differently with
 * no change from the server: a rollout's next step, or an A/B test's start. Null when
 * nothing is scheduled.
 */
export function nextChangeAt(config: FlagConfigDto, now: number): number | null {
  if (!config.enabled || config.killed) {
    return null;
  }
  const strategy = config.strategy;
  if (strategy.kind === 'rollout') {
    const next = rolloutProgress(strategy, now).next;
    return next ? Date.parse(next.startsAt) : null;
  }
  if (strategy.kind === 'ab-test') {
    const startsAt = Date.parse(strategy.startedAt);
    return startsAt > now ? startsAt : null;
  }
  return null;
}

/**
 * The bucket, 0 to 9 999, that `subject` (a user's attribute value) falls in for one
 * strategy of one flag: MurmurHash3 (x86, 32-bit, seed 0) of the UTF-8 bytes of
 * `<flagKey>:<strategyKind>:<subject>`, modulo `BUCKETS`. A user keeps their bucket as a
 * rollout grows; the strategy kind keeps a flag's rollout and A/B test from sorting
 * users the same way.
 */
export function bucket(flagKey: string, strategyKind: string, subject: string): number {
  return murmur3(utf8(`${flagKey}:${strategyKind}:${subject}`)) % BUCKETS;
}

/** The index of the variant `slot` (0 to 9 999) falls in, with weights stacked in order. */
export function pickVariant(weights: readonly number[], slot: number): number {
  let end = 0;
  for (const [index, weight] of weights.entries()) {
    end += weight * (BUCKETS / 100);
    if (slot < end) {
      return index;
    }
  }
  return -1;
}

/** An attribute as text, or null when the context lacks it. */
function attribute(context: EvaluationContext, name: string): string | null {
  const value = context[name];
  return value === null || value === undefined ? null : String(value);
}

/** Whether `rule` matches. A missing attribute matches no rule, `is-not-one-of` included. */
function matches(rule: TargetingRuleDto, context: EvaluationContext): boolean {
  const value = attribute(context, rule.attribute);
  if (value === null) {
    return false;
  }
  switch (rule.operator) {
    case TargetingOperator.IsOneOf:
      return rule.values.includes(value);
    case TargetingOperator.IsNotOneOf:
      return !rule.values.includes(value);
    case TargetingOperator.StartsWith:
      return rule.values.some((candidate) => value.startsWith(candidate));
    case TargetingOperator.EndsWith:
      return rule.values.some((candidate) => value.endsWith(candidate));
    default:
      return rule.values.some((candidate) => value.includes(candidate));
  }
}

/** The UTF-8 bytes of `text`. Lone surrogates become U+FFFD, as `TextEncoder` does. */
export function utf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of text) {
    let code = char.codePointAt(0) ?? 0xfffd;
    if (code >= 0xd800 && code <= 0xdfff) {
      code = 0xfffd;
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return Uint8Array.from(bytes);
}

/** MurmurHash3, x86 32-bit, as an unsigned integer. */
export function murmur3(bytes: Uint8Array, seed = 0): number {
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  let h = seed >>> 0;
  const blocks = bytes.length - (bytes.length % 4);
  for (let i = 0; i < blocks; i += 4) {
    let k =
      (bytes[i] ?? 0) |
      ((bytes[i + 1] ?? 0) << 8) |
      ((bytes[i + 2] ?? 0) << 16) |
      ((bytes[i + 3] ?? 0) << 24);
    k = Math.imul(k, c1);
    k = (k << 15) | (k >>> 17);
    k = Math.imul(k, c2);
    h ^= k;
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  // The last one to three bytes.
  const tail = bytes.length & 3;
  if (tail > 0) {
    let k = 0;
    if (tail === 3) {
      k ^= (bytes[blocks + 2] ?? 0) << 16;
    }
    if (tail >= 2) {
      k ^= (bytes[blocks + 1] ?? 0) << 8;
    }
    k ^= bytes[blocks] ?? 0;
    k = Math.imul(k, c1);
    k = (k << 15) | (k >>> 17);
    k = Math.imul(k, c2);
    h ^= k;
  }
  h ^= bytes.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
