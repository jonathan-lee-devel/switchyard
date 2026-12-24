# @jdevel/switchyard-angular-client-sdk

The Angular SDK for [Switchyard](https://github.com/jonathan-lee-devel/switchyard), the
free, open-source feature flag service you host yourself. Each flag is an Angular signal,
and the server keeps it current over server-sent events: flip a flag or pull a kill
switch in the admin, and every open app follows within a moment, with no polling and no
redeploy.

```sh
npm install @jdevel/switchyard-angular-client-sdk
```

Requires Angular 22 and a Switchyard instance. Each environment's SDK keys are on its
Environments page in the admin.

## Quick start

Connect the app once, in its providers:

```ts
// app.config.ts
import { type ApplicationConfig } from '@angular/core';
import { provideSwitchyard } from '@jdevel/switchyard-angular-client-sdk';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSwitchyard({
      sdkKey: 'sysdk_…', // the environment's SDK key
      baseUrl: 'https://flags.example.com', // your Switchyard instance
    }),
  ],
};
```

Then read flags as signals anywhere:

```ts
import { Component, computed, inject } from '@angular/core';
import { Switchyard } from '@jdevel/switchyard-angular-client-sdk';

@Component({
  selector: 'app-checkout',
  template: `
    @if (newCheckout()) {
      <app-checkout-v2 />
    } @else {
      <app-checkout-legacy />
    }
    <button>{{ ctaLabel() }}</button>
  `,
})
export class Checkout {
  private readonly sy = inject(Switchyard);

  // Signal<boolean>: updated live as the flag changes.
  readonly newCheckout = this.sy.flag('new-checkout-flow');

  // Signal<string>: the A/B test arm this user is in.
  readonly cta = this.sy.variant('cta-copy', 'control');
  readonly ctaLabel = computed(() => (this.cta() === 'ship-it' ? 'Ship it' : 'Continue'));
}
```

`flag(key, defaultValue = false)` reads a boolean flag and `variant(key, defaultValue?)`
a variant flag. A signal holds its default until flags load, and for a flag the
environment doesn't have. Asking twice for the same flag returns the same signal.

## Typed flags

Declare the app's flags once to type their keys and values:

```ts
// flags.ts
declare module '@jdevel/switchyard-angular-client-sdk' {
  interface SwitchyardFlags {
    'new-checkout-flow': boolean;
    'cta-copy': 'control' | 'ship-it';
  }
}
```

Now `flag()` accepts only boolean flags' keys, `variant()` only variant flags', and
`variant('cta-copy', 'control')` is a `Signal<'control' | 'ship-it'>`. A misspelt key is
a compile error. The declaration is a promise the app makes rather than a check: a value
added in the admin reaches the app before its types do.

## The current user

Rollouts, A/B tests and targeting rules decide per user, from attributes you give the
SDK:

```ts
provideSwitchyard({ sdkKey, baseUrl, context: { userId: 'anonymous' } });

// Later, after sign-in:
inject(Switchyard).identify({ userId: user.id, plan: user.plan, country: user.country });
```

Every signal follows `identify()` at once. Flags are evaluated in the app: user
attributes never leave it, and the API never sees who the user is. A rollout or A/B test
places each user by the attribute it buckets by (usually `userId`), so a user keeps their
answer across visits and as a rollout grows. A user without that attribute gets the
flag's off value.

A project's flags can only use the attributes listed on its User attributes page in the
admin, so add each one there under the name you pass here. Names are case-sensitive, and an
attribute the project doesn't list has no effect.

`evaluation(key)` gives the value with the reason for it, for debugging or analytics:

```ts
sy.evaluation('new-checkout-flow')();
// { value: true, reason: { kind: 'rollout', included: true } }
```

## Loading and connection status

- `sy.ready()` is true once flags have loaded.
- `sy.status()` is where the connection stands: `connecting`, `live`, `reconnecting`
  (flags keep their last values while it retries), `unauthorized` (the SDK key was
  revoked, or its environment or project deleted; the SDK stops trying) or `stopped`.
- `await sy.whenReady(timeoutMs?)` resolves `true` once flags load, or `false` if they
  won't (the key was refused, the timeout passed, or on the server without flags). It
  never hangs.

To keep the first render from showing defaults and then changing, let the app wait for
flags briefly as it starts:

```ts
provideSwitchyard({ sdkKey, baseUrl, waitForFlagsMs: 500 });
```

## Server-side rendering

With Angular SSR, the server fetches the flags once for each request it renders, renders
with them and hands them to the browser in the page. The browser starts from those
flags, so the page doesn't change as it hydrates, and then connects the live stream.

```ts
provideSwitchyard({
  sdkKey,
  baseUrl: 'https://flags.example.com',
  // Where the server reaches the API, if not at baseUrl (an internal address, say).
  serverBaseUrl: 'http://switchyard-api:3000',
  // How long a render waits for flags before rendering defaults. 0 turns it off.
  serverTimeoutMs: 1000,
});
```

- The server needs an absolute URL for the API: `serverBaseUrl`, or `baseUrl` if that
  is absolute.
- A server shares one request between the pages it renders at once, and reuses flags for
  5 seconds, so a busy site makes about a dozen requests a minute per key.
- Prerendered pages, and `ng build`, use defaults: a build never calls the API.

## Testing

`provideSwitchyardTesting()` gives tests flags that are ready at once, with no network:

```ts
import { TestBed } from '@angular/core/testing';
import {
  SwitchyardTestingController,
  provideSwitchyardTesting,
} from '@jdevel/switchyard-angular-client-sdk';

TestBed.configureTestingModule({
  providers: [provideSwitchyardTesting({ 'new-checkout-flow': true, 'cta-copy': 'ship-it' })],
});

// Change flags mid-test, as the API would:
const flags = TestBed.inject(SwitchyardTestingController);
flags.set('new-checkout-flow', false);
flags.remove('cta-copy');
flags.setStatus('unauthorized');
```

A value is served to everyone. To test a rollout, an A/B test or targeting rules, pass
a whole flag config (`FlagConfigDto`) instead, and set the user with `context` or
`identify()`.

## Reference

### `provideSwitchyard(config)`

| Option            | Default          | What it does                                                               |
| ----------------- | ---------------- | -------------------------------------------------------------------------- |
| `sdkKey`          | required         | The environment's SDK key, `sysdk_…`. It throws at once for anything else. |
| `baseUrl`         | the app's origin | Where the Switchyard API is.                                               |
| `context`         | `{}`             | Who flags are evaluated for, until `identify()`.                           |
| `waitForFlagsMs`  | none             | How long the app's start may wait for flags.                               |
| `serverTimeoutMs` | `1000`           | How long a server render waits for flags. `0` renders defaults.            |
| `serverBaseUrl`   | `baseUrl`        | Where the server reaches the API.                                          |

### `Switchyard`

| Member                        | Returns                                             |
| ----------------------------- | --------------------------------------------------- |
| `flag(key, defaultValue?)`    | `Signal<boolean>`                                   |
| `variant(key, defaultValue?)` | `Signal<string>` (`\| undefined` without a default) |
| `evaluation(key)`             | `Signal<Evaluation \| null>`                        |
| `identify(context)`           | Sets the user flags are evaluated for               |
| `context`                     | `Signal<EvaluationContext>`                         |
| `ready`                       | `Signal<boolean>`                                   |
| `status`                      | `Signal<SwitchyardStatus>`                          |
| `whenReady(timeoutMs?)`       | `Promise<boolean>`                                  |

In development builds, the SDK warns once in the console when an app reads a flag the
environment doesn't have, or reads a flag as the wrong kind.

## How it works

The SDK opens `GET /api/sdk/v1/stream` with the SDK key in the `Authorization` header and
never sends cookies. The stream starts with every flag in the key's environment, then
sends each change as it happens. The SDK evaluates flags itself, with the rules in
[`@jdevel/switchyard-common`](https://www.npmjs.com/package/@jdevel/switchyard-common). It reconnects
with backoff after a dropped connection, and gets a fresh snapshot each time.

SDK keys are public: they ship inside the app, and they only read flags.

## License

MIT
