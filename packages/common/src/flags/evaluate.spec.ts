import { BUCKETS, bucket, evaluate, murmur3, nextChangeAt, pickVariant, utf8 } from './evaluate.js';
import type { FlagConfigDto, FlagStrategyDto } from './flag.dto.js';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-20T12:00:00.000Z');
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

function config(strategy: FlagStrategyDto, fields: Partial<FlagConfigDto> = {}): FlagConfigDto {
  return {
    key: 'checkout-v2',
    type: 'boolean',
    values: [false, true],
    enabled: true,
    killed: false,
    strategy,
    updatedAt: at(-1),
    ...fields,
  };
}

const users = (count: number) => Array.from({ length: count }, (_, i) => ({ userId: `user-${i}` }));

/** 10% from 10 hours ago, 50% from an hour ago, everyone in 10 hours. */
const LONG_STEPS = [
  { percentage: 10, startsAt: at(-10) },
  { percentage: 50, startsAt: at(-1) },
  { percentage: 100, startsAt: at(10) },
];

/** 10% from an hour ago, 50% in 2 hours. */
const SHORT_STEPS = [
  { percentage: 10, startsAt: at(-1) },
  { percentage: 50, startsAt: at(2) },
];

function rollout(pausedAt: string | null = null, steps = SHORT_STEPS): FlagStrategyDto {
  return { kind: 'rollout', serve: true, bucketBy: 'userId', pausedAt, steps };
}

/** The share of 10 000 users `strategy` serves true at `now`. */
function share(strategy: FlagStrategyDto, now = NOW): number {
  return (
    users(10_000).filter((user) => evaluate(config(strategy), user, now).value === true).length /
    10_000
  );
}

// Expected values come from an independent implementation of MurmurHash3 x86_32, so
// every SDK can check its own against the same numbers.
describe('murmur3', () => {
  it.each([
    ['', 0],
    ['hello', 613_153_351],
    ['The quick brown fox jumps over the lazy dog', 776_992_547],
    ['abc', 3_017_643_002],
    ['abcd', 1_139_631_978],
    ['ü', 2_017_519_274],
    ['日本', 3_302_619_458],
    ['😀', 3_199_479_546],
  ])('hashes the UTF-8 bytes of %j to %i', (text, hash) => {
    expect(murmur3(utf8(text))).toBe(hash);
  });
});

describe('utf8', () => {
  it('encodes one to four bytes a character', () => {
    expect([...utf8('aü日😀')]).toEqual([
      0x61, 0xc3, 0xbc, 0xe6, 0x97, 0xa5, 0xf0, 0x9f, 0x98, 0x80,
    ]);
  });

  it('replaces a lone surrogate with U+FFFD', () => {
    expect([...utf8('\ud800')]).toEqual([0xef, 0xbf, 0xbd]);
  });
});

describe('bucket', () => {
  it.each([
    ['checkout-v2', 'rollout', 'user-1', 3157],
    ['checkout-v2', 'rollout', 'user-2', 6098],
    ['checkout-v2', 'ab-test', 'user-1', 2160],
    ['pricing-headline', 'ab-test', '42', 1016],
    ['dark-mode', 'rollout', 'jörg@example.com', 5838],
    ['dark-mode', 'rollout', '😀', 4400],
  ])('puts %s %s %s in bucket %i', (flag, kind, subject, expected) => {
    expect(bucket(flag, kind, subject)).toBe(expected);
  });

  it('spreads users evenly over the buckets', () => {
    const tenths = Array.from({ length: 10 }, () => 0);
    for (const { userId } of users(20_000)) {
      const slot = bucket('checkout-v2', 'rollout', userId);
      tenths[Math.floor(slot / (BUCKETS / 10))] += 1;
    }

    for (const count of tenths) {
      expect(count).toBeGreaterThan(1_800);
      expect(count).toBeLessThan(2_200);
    }
  });
});

describe('pickVariant', () => {
  it('stacks the weights in order', () => {
    expect(pickVariant([50, 30, 20], 0)).toBe(0);
    expect(pickVariant([50, 30, 20], 4_999)).toBe(0);
    expect(pickVariant([50, 30, 20], 5_000)).toBe(1);
    expect(pickVariant([50, 30, 20], 8_000)).toBe(2);
    expect(pickVariant([50, 30, 20], 9_999)).toBe(2);
  });

  it('never picks a variant with no weight', () => {
    expect(pickVariant([0, 100], 0)).toBe(1);
  });
});

describe('evaluate', () => {
  const everyone: FlagStrategyDto = { kind: 'everyone', serve: true };

  it('serves the off value when the flag is off, ahead of the kill switch', () => {
    expect(evaluate(config(everyone, { enabled: false, killed: true }), {}, NOW)).toEqual({
      value: false,
      reason: { kind: 'off' },
    });
  });

  it('serves the off value when killed', () => {
    expect(evaluate(config(everyone, { killed: true }), {}, NOW)).toEqual({
      value: false,
      reason: { kind: 'killed' },
    });
  });

  it('serves everyone the same value', () => {
    expect(evaluate(config(everyone), {}, NOW)).toEqual({
      value: true,
      reason: { kind: 'everyone' },
    });
  });

  describe('a rollout', () => {
    it('serves its value to the live percentage of users, and the off value to the rest', () => {
      expect(share(rollout(null, LONG_STEPS))).toBeCloseTo(0.5, 1);
    });

    it('keeps users in as it grows', () => {
      const inAtTen = users(2_000).filter(
        (user) => evaluate(config(rollout(null, LONG_STEPS)), user, NOW - 5 * HOUR).value === true,
      );

      expect(inAtTen.length).toBeGreaterThan(0);
      for (const user of inAtTen) {
        expect(evaluate(config(rollout(null, LONG_STEPS)), user, NOW).value).toBe(true);
      }
    });

    it('serves the step live when it was paused', () => {
      expect(share(rollout(at(-5), LONG_STEPS))).toBeCloseTo(0.1, 1);
    });

    it('says whether the user is in', () => {
      // user-1 is in bucket 3157: out at 10%, in at 50%.
      expect(
        evaluate(config(rollout(null, LONG_STEPS)), { userId: 'user-1' }, NOW - 5 * HOUR),
      ).toEqual({
        value: false,
        reason: { kind: 'rollout', included: false },
      });
      expect(evaluate(config(rollout(null, LONG_STEPS)), { userId: 'user-1' }, NOW)).toEqual({
        value: true,
        reason: { kind: 'rollout', included: true },
      });
    });

    it('serves the off value to a user without the attribute it buckets by', () => {
      expect(evaluate(config(rollout(null, LONG_STEPS)), { email: 'a@example.com' }, NOW)).toEqual({
        value: false,
        reason: { kind: 'missing-attribute', attribute: 'userId' },
      });
      expect(evaluate(config(rollout(null, LONG_STEPS)), { userId: null }, NOW).reason.kind).toBe(
        'missing-attribute',
      );
    });

    it('buckets numbers and booleans by their text', () => {
      expect(evaluate(config(rollout(null, LONG_STEPS)), { userId: 42 }, NOW)).toEqual(
        evaluate(config(rollout(null, LONG_STEPS)), { userId: '42' }, NOW),
      );
    });
  });

  describe('an A/B test', () => {
    const variants = config(
      {
        kind: 'ab-test',
        bucketBy: 'userId',
        startedAt: at(-1),
        variants: [
          { value: 'control', weight: 50 },
          { value: 'short', weight: 30 },
          { value: 'long', weight: 20 },
        ],
      },
      { key: 'hero-copy', type: 'variants', values: ['control', 'short', 'long'] },
    );

    it('splits users by weight', () => {
      const counts = new Map<unknown, number>();
      for (const user of users(10_000)) {
        const { value } = evaluate(variants, user, NOW);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }

      expect((counts.get('control') ?? 0) / 10_000).toBeCloseTo(0.5, 1);
      expect((counts.get('short') ?? 0) / 10_000).toBeCloseTo(0.3, 1);
      expect((counts.get('long') ?? 0) / 10_000).toBeCloseTo(0.2, 1);
    });

    it('gives a user the same variant every time, and names it', () => {
      const first = evaluate(variants, { userId: 'user-7' }, NOW);

      expect(evaluate(variants, { userId: 'user-7' }, NOW + HOUR)).toEqual(first);
      expect(first.reason.kind).toBe('ab-test');
    });

    it('serves the off value until it starts', () => {
      expect(evaluate(variants, { userId: 'user-7' }, NOW - 2 * HOUR)).toEqual({
        value: 'control',
        reason: { kind: 'ab-test-pending' },
      });
    });

    it('serves the off value to a user without the attribute it buckets by', () => {
      expect(evaluate(variants, {}, NOW)).toEqual({
        value: 'control',
        reason: { kind: 'missing-attribute', attribute: 'userId' },
      });
    });
  });

  describe('targeting', () => {
    const targeting = config({
      kind: 'targeting',
      fallthrough: false,
      rules: [
        {
          attribute: 'plan',
          operator: 'is-one-of',
          values: ['enterprise', 'business'],
          serve: true,
        },
        { attribute: 'email', operator: 'ends-with', values: ['@acme.io'], serve: true },
        { attribute: 'country', operator: 'is-not-one-of', values: ['US'], serve: true },
        { attribute: 'segment', operator: 'starts-with', values: ['beta-'], serve: true },
        { attribute: 'userAgent', operator: 'contains', values: ['Mobile'], serve: true },
      ],
    });

    it.each([
      [{ plan: 'enterprise' }, 0],
      [{ email: 'sam@acme.io' }, 1],
      [{ country: 'DE' }, 2],
      [{ segment: 'beta-testers' }, 3],
      [{ userAgent: 'Safari Mobile 18' }, 4],
    ])('matches %j by rule %i', (context, rule) => {
      expect(evaluate(targeting, context, NOW)).toEqual({
        value: true,
        reason: { kind: 'targeting', rule },
      });
    });

    it('lets the first matching rule win', () => {
      expect(evaluate(targeting, { plan: 'business', country: 'DE' }, NOW).reason).toEqual({
        kind: 'targeting',
        rule: 0,
      });
    });

    it('serves the fallthrough when no rule matches', () => {
      expect(evaluate(targeting, { plan: 'free', country: 'US' }, NOW)).toEqual({
        value: false,
        reason: { kind: 'targeting', rule: null },
      });
    });

    it('matches no rule on a missing attribute, is-not-one-of included', () => {
      expect(evaluate(targeting, {}, NOW).reason).toEqual({ kind: 'targeting', rule: null });
    });

    it('compares case-sensitively', () => {
      expect(evaluate(targeting, { plan: 'Enterprise', country: 'US' }, NOW).value).toBe(false);
      expect(evaluate(targeting, { email: 'SAM@ACME.IO', country: 'US' }, NOW).value).toBe(false);
    });
  });
});

describe('nextChangeAt', () => {
  it("is a running rollout's next step", () => {
    expect(nextChangeAt(config(rollout()), NOW)).toBe(Date.parse(at(2)));
  });

  it('is nothing for a paused or finished rollout', () => {
    expect(nextChangeAt(config(rollout(at(0))), NOW)).toBeNull();
    expect(nextChangeAt(config(rollout()), NOW + 3 * HOUR)).toBeNull();
  });

  it("is an A/B test's start, until it starts", () => {
    const test = config({
      kind: 'ab-test',
      bucketBy: 'userId',
      startedAt: at(1),
      variants: [
        { value: false, weight: 50 },
        { value: true, weight: 50 },
      ],
    });

    expect(nextChangeAt(test, NOW)).toBe(Date.parse(at(1)));
    expect(nextChangeAt(test, NOW + 2 * HOUR)).toBeNull();
  });

  it('is nothing for a flag that is off, killed, or serves without a schedule', () => {
    expect(nextChangeAt(config(rollout(), { enabled: false }), NOW)).toBeNull();
    expect(nextChangeAt(config(rollout(), { killed: true }), NOW)).toBeNull();
    expect(nextChangeAt(config({ kind: 'everyone', serve: true }), NOW)).toBeNull();
  });
});
