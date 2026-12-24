// The docs page's code samples. They follow packages/angular/README.md, which is
// checked against the SDK.

export const INSTALL = 'npm install @jdevel/switchyard-angular-client-sdk';

export const APP_CONFIG = `import { provideSwitchyard } from '@jdevel/switchyard-angular-client-sdk';

export const appConfig: ApplicationConfig = {
  providers: [
    provideSwitchyard({
      sdkKey: 'sysdk_…', // the environment's SDK key
      baseUrl: 'https://flags.example.com',
    }),
  ],
};`;

export const COMPONENT = `@Component({
  selector: 'app-checkout',
  template: \`
    @if (newCheckout()) { <app-checkout-v2 /> }
    @else { <app-checkout-legacy /> }
    <button>{{ ctaLabel() }}</button>
  \`,
})
export class Checkout {
  private readonly sy = inject(Switchyard);

  // Signal<boolean>, updated live
  readonly newCheckout = this.sy.flag('new-checkout-flow');

  // Signal<string>, this user's A/B arm
  readonly cta = this.sy.variant('cta-copy', 'control');
  readonly ctaLabel = computed(() =>
    this.cta() === 'ship-it' ? 'Ship it' : 'Continue');
}`;

export const TYPED_FLAGS = `declare module '@jdevel/switchyard-angular-client-sdk' {
  interface SwitchyardFlags {
    'new-checkout-flow': boolean;
    'cta-copy': 'control' | 'ship-it';
  }
}

// Signal<'control' | 'ship-it'>
sy.variant('cta-copy', 'control');

// Compile error: not a declared flag
sy.flag('dark-mood');`;

export const IDENTIFY = `provideSwitchyard({ sdkKey, baseUrl, context: { userId: 'anonymous' } });

// Later, after sign-in:
inject(Switchyard).identify({ userId: user.id, plan: user.plan });`;

export const USER_ATTRIBUTES = `inject(Switchyard).identify({
  userId: claims.sub,
  email: claims.email,
  plan: claims.plan,
  betaTester: profile.betaTester, // true matches a rule's "true"
});`;

export const EVALUATION = `sy.evaluation('new-checkout-flow')();
// { value: true, reason: { kind: 'rollout', included: true } }`;

export const WAIT_FOR_FLAGS = `provideSwitchyard({ sdkKey, baseUrl, waitForFlagsMs: 500 });

// Or wait yourself: true once flags load, false if they won't.
const loaded = await sy.whenReady(1000);`;

export const SSR = `provideSwitchyard({
  sdkKey,
  baseUrl: 'https://flags.example.com',
  // Where the server reaches the API, if not at baseUrl.
  serverBaseUrl: 'http://switchyard-api:3000',
  // How long a render waits for flags. 0 turns it off.
  serverTimeoutMs: 1000,
});`;

export const TESTING = `TestBed.configureTestingModule({
  providers: [
    provideSwitchyardTesting({ 'new-checkout-flow': true, 'cta-copy': 'ship-it' }),
  ],
});

// Change flags mid-test, as the API would:
const flags = TestBed.inject(SwitchyardTestingController);
flags.set('new-checkout-flow', false);
flags.remove('cta-copy');
flags.setStatus('unauthorized');`;
