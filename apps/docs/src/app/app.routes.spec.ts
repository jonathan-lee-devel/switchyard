import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { LandingPage } from './landing/landing-page';

describe('routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('serves the landing page at the root, with its page title', async () => {
    const harness = await RouterTestingHarness.create();

    const page = await harness.navigateByUrl('/', LandingPage);

    expect(page).toBeInstanceOf(LandingPage);
    expect(TestBed.inject(Title).getTitle()).toContain('Switchyard');
  });

  it('sends unknown paths back to the landing page', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/no-such-page');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('SHIP IT.');
  });

  it('serves the Angular SDK docs, and sends /docs there', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/docs');

    expect(TestBed.inject(Router).url).toBe('/docs/angular');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('ANGULAR SDK');
    expect(TestBed.inject(Title).getTitle()).toBe('Angular SDK · Switchyard docs');
  });
});
