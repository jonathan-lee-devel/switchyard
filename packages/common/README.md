# @jdevel/switchyard-common

Shared types and flag evaluation for [Switchyard](https://github.com/jonathan-lee-devel/switchyard),
the free, open-source feature flag service you host yourself.

Most apps don't need this package directly: install the SDK for your framework, such as
`@jdevel/switchyard-angular-client-sdk`, which depends on it. Use it to build an SDK of
your own, or to type calls to a Switchyard API.

```sh
npm install @jdevel/switchyard-common
```

It has no dependencies, ships as ES modules with TypeScript types, and runs in browsers
and Node.js.

## What's inside

- **The API's request and response shapes**, such as `FlagDto`, `FlagConfigDto` and
  `FlagSnapshotDto`, and the SDK routes `SDK_FLAGS_PATH` and `SDK_STREAM_PATH`.
- **Flag evaluation**: what a flag serves to one user. Every Switchyard SDK follows it, so
  a user gets the same answer from each.

```ts
import { type FlagConfigDto, evaluate, nextChangeAt } from '@jdevel/switchyard-common';

declare const config: FlagConfigDto; // from GET /api/sdk/v1/flags or the stream

const { value, reason } = evaluate(config, { userId: '42', plan: 'pro' }, Date.now());
// value: true, reason: { kind: 'rollout', included: true }

// When a rollout's next step or an A/B test's start changes the answer, if ever.
const recheckAt = nextChangeAt(config, Date.now());
```

## How evaluation works

1. A flag that is off, or killed, serves its off value: the first of its `values`.
2. **Everyone** serves one value to every user.
3. A **rollout** serves its value to the live step's percentage of users and the off value
   to the rest. A paused rollout stays at the step live when it was paused.
4. An **A/B test** splits users between its variants by weight. Before it starts, everyone
   gets the off value.
5. **Targeting** rules run in order and the first match wins; with no match, the
   fallthrough is served. Comparisons are case-sensitive, and a user without a rule's
   attribute matches no rule, `is-not-one-of` included.

Rollouts and A/B tests place a user with `bucket`: MurmurHash3 (x86, 32-bit, seed 0) of the
UTF-8 bytes of `<flagKey>:<strategyKind>:<attribute value>`, modulo 10 000. A user is in a
rollout at _p_% when their bucket is below _p_ × 100, so they stay in as it grows. A user
without the attribute a rollout or A/B test buckets by gets the off value.

## License

MIT
