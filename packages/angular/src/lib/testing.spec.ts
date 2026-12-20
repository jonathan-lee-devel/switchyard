import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Switchyard } from './switchyard';
import { SwitchyardTestingController, provideSwitchyardTesting } from './testing';

/** A component as an app writes one, to test the way apps will. */
@Component({
  selector: 'sy-checkout',
  template: `
    @if (newCheckout()) {
      <p>New checkout</p>
    } @else {
      <p>Old checkout</p>
    }
    <button type="button">{{ cta() }}</button>
  `,
})
class Checkout {
  private readonly sy = inject(Switchyard);
  readonly newCheckout = this.sy.flag('new-checkout-flow');
  readonly cta = this.sy.variant('cta-copy', 'control');
}

function render(flags = {}) {
  TestBed.configureTestingModule({ providers: [provideSwitchyardTesting(flags)] });
  const fixture = TestBed.createComponent(Checkout);
  fixture.detectChanges();
  return fixture;
}

/** What the component shows: its paragraph and its button, one after the other. */
const text = (fixture: { nativeElement: HTMLElement }) =>
  [...fixture.nativeElement.querySelectorAll('p, button')]
    .map((element) => element.textContent?.trim())
    .join(' ');

describe('provideSwitchyardTesting', () => {
  it('serves the given flags from the start, with no network', () => {
    const fixture = render({ 'new-checkout-flow': true, 'cta-copy': 'Ship it' });
    const sy = TestBed.inject(Switchyard);

    expect(text(fixture)).toBe('New checkout Ship it');
    expect(sy.ready()).toBe(true);
    expect(sy.status()).toBe('live');
  });

  it('serves defaults for flags it was not given', () => {
    expect(text(render())).toBe('Old checkout control');
  });

  it('changes flags mid-test through the controller', async () => {
    const fixture = render({ 'new-checkout-flow': true });
    const controller = TestBed.inject(SwitchyardTestingController);

    controller.set('new-checkout-flow', false);
    controller.set('cta-copy', 'b');
    await fixture.whenStable();
    expect(text(fixture)).toBe('Old checkout b');

    controller.remove('cta-copy');
    controller.setAll({ 'new-checkout-flow': true });
    await fixture.whenStable();
    expect(text(fixture)).toBe('New checkout control');
  });

  it('takes whole configs, to test strategies', () => {
    TestBed.configureTestingModule({
      providers: [
        provideSwitchyardTesting(
          {
            beta: {
              key: 'beta',
              type: 'boolean',
              values: [false, true],
              enabled: true,
              killed: false,
              strategy: {
                kind: 'targeting',
                fallthrough: false,
                rules: [{ attribute: 'plan', operator: 'is-one-of', values: ['pro'], serve: true }],
              },
              updatedAt: '2026-12-20T00:00:00.000Z',
            },
          },
          { context: { plan: 'free' } },
        ),
      ],
    });
    const sy = TestBed.inject(Switchyard);
    expect(sy.flag('beta')()).toBe(false);

    sy.identify({ plan: 'pro' });

    expect(sy.flag('beta')()).toBe(true);
  });

  it('moves the status, to test how the app shows it', () => {
    render();
    TestBed.inject(SwitchyardTestingController).setStatus('unauthorized');

    expect(TestBed.inject(Switchyard).status()).toBe('unauthorized');
  });
});
