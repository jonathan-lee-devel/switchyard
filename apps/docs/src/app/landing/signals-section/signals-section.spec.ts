import { TestBed } from '@angular/core/testing';
import { SignalsSection } from './signals-section';

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | null | undefined): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

describe('SignalsSection', () => {
  let host: HTMLElement;

  beforeEach(async () => {
    const fixture = TestBed.createComponent(SignalsSection);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("shows the SDK's stream, as the API serves it", () => {
    expect(text(host.querySelector('.stream__endpoint'))).toBe(
      'GET /api/sdk/v1/stream · text/event-stream',
    );
  });

  it('shows a kill switch arriving as a flag event', () => {
    const [event, data] = [...host.querySelectorAll('.stream__event .code__line')].map(text);

    expect(event).toBe('event: flag');
    expect(data).toBe('data: {"key":"new-checkout-flow","killed":true,…}');
  });
});
