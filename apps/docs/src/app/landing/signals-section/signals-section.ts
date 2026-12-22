import { Component } from '@angular/core';
import { FlagStreamEvent, SDK_STREAM_PATH } from '@jdevel/switchyard-common';
import { SECTION_IDS } from '../site-links';
import { highlight } from './highlight';

// Illustrative usage of the Angular SDK: flags and variants are read-only signals
// that the SDK keeps current from the server's SSE stream.
const WIDE_SAMPLE = `import { Component, computed, inject } from '@angular/core';
import { Switchyard } from '@jdevel/switchyard-angular-client-sdk';

@Component({
  selector: 'app-checkout',
  template: \`
    @if (newCheckout()) { <app-checkout-v2 /> }
    @else { <app-checkout-legacy /> }
    <button>{{ ctaLabel() }}</button>
  \`,
})
export class CheckoutComponent {
  private readonly sy = inject(Switchyard);

  // Signal<boolean>, updated live over SSE
  readonly newCheckout = this.sy.flag('new-checkout-flow');

  // Signal<'a' | 'b'>, the A/B variant for this user
  readonly cta = this.sy.variant('cta-copy', 'a');
  readonly ctaLabel = computed(() =>
    this.cta() === 'b' ? 'Ship it' : 'Continue');
}`;

// The same sample re-wrapped to fit a phone screen without horizontal scrolling.
const COMPACT_SAMPLE = `import { Switchyard }
from '@jdevel/switchyard-angular-client-sdk';

@Component({
  template: \`
    @if (newCheckout()) {
      <app-checkout-v2 />
    }
    <button>{{ ctaLabel() }}</button>\`,
})
export class CheckoutComponent {
  sy = inject(Switchyard);

  // Signal<boolean>, live over SSE
  newCheckout =
    this.sy.flag('new-checkout-flow');

  // Signal<'a' | 'b'>
  cta =
    this.sy.variant('cta-copy', 'a');
  ctaLabel = computed(() =>
    this.cta() === 'b'
      ? 'Ship it' : 'Continue');
}`;

@Component({
  selector: 'app-signals-section',
  templateUrl: './signals-section.html',
  styleUrl: './signals-section.scss',
})
export class SignalsSection {
  protected readonly sectionId = SECTION_IDS.signals;
  protected readonly wideLines = highlight(WIDE_SAMPLE);
  protected readonly compactLines = highlight(COMPACT_SAMPLE);
  protected readonly chips = ['ANGULAR', 'SIGNALS', 'SSE', 'TYPESCRIPT'];

  /** The stream an app's SDK reads, with its SDK key; the key picks the project and environment. */
  protected readonly streamPath = SDK_STREAM_PATH;

  /** A `flag` event as the stream sends it when the kill switch is pulled, abridged. */
  protected readonly sseEvent = {
    event: FlagStreamEvent.Flag,
    data: '{"key":"new-checkout-flow","killed":',
    value: 'true',
    end: ',…}',
  };
}
