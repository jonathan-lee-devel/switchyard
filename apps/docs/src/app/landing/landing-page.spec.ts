import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LandingPage } from './landing-page';
import { SECTION_IDS, SITE_LINKS } from './site-links';

describe('LandingPage', () => {
  let fixture: ComponentFixture<LandingPage>;
  let host: HTMLElement;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);

    fixture = TestBed.createComponent(LandingPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => httpTesting.verify());

  it('presents Switchyard as free, open source and self-hosted', () => {
    httpTesting.expectOne('/api/health');

    expect(host.querySelector('h1')?.textContent).toContain('Ship it.');
    expect(host.textContent).toContain('Free & open source');
    expect(host.textContent).toContain('no paid plans');
    expect(host.textContent).not.toMatch(/pricing|talk to sales/i);
  });

  it('renders every section the navigation links to', () => {
    httpTesting.expectOne('/api/health');

    const missing = Object.values(SECTION_IDS).filter((id) => !host.querySelector(`#${id}`));

    expect(missing).toEqual([]);
  });

  it('shows the Angular signals example with its SSE stream', () => {
    httpTesting.expectOne('/api/health');
    const code = host.querySelector('.code--wide')?.textContent ?? '';

    expect(code).toContain("readonly newCheckout = this.sy.flag('new-checkout-flow');");
    expect(code).toContain("readonly cta = this.sy.variant('cta-copy', 'a');");
    expect(host.querySelector('.stream')?.textContent).toContain('/api/sdk/v1/stream');
  });

  it('points the main calls to action at the docs and the repository', () => {
    httpTesting.expectOne('/api/health');
    const hrefs = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'));

    expect(hrefs).toContain(SITE_LINKS.docs);
    expect(hrefs).toContain(SITE_LINKS.github);
  });

  it('sends its self-host buttons to the self-hosting docs', () => {
    httpTesting.expectOne('/api/health');

    const buttons = [...host.querySelectorAll('main .btn--primary')].filter((button) =>
      button.textContent?.includes('Self-host'),
    );

    expect(
      buttons.map((button) => [button.textContent?.trim(), button.getAttribute('href')]),
    ).toEqual([
      ['Self-host for free', '/docs/self-hosting'],
      ['Self-host it', '/docs/self-hosting'],
    ]);
  });

  it('reports the self-hosted API status in the footer', async () => {
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect(host.querySelector('footer [role="status"]')?.textContent).toContain('API unreachable');
  });
});
