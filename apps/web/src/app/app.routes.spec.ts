import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { NAV_GROUPS } from './navigation';
import { provideFakeFlagsApi } from './flags/fake-flags-api';

describe('routes', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The flags page loads flags; these specs are about the shell, not that data.
        provideFakeFlagsApi(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // The shell's sidebar checks the API's health once it renders.
    httpTesting.match('/api/health');
    httpTesting.verify();
  });

  it('opens the overview at the root', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe('/overview');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Overview');
    expect(TestBed.inject(Title).getTitle()).toBe('Overview · Switchyard Admin');
  });

  it('sends unknown paths to the overview', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/no-such-page');

    expect(TestBed.inject(Router).url).toBe('/overview');
  });

  const items = NAV_GROUPS.flatMap((group) => group.items);

  it.each(items.map((item) => [item.path, item.label]))(
    'serves /%s with the "%s" heading and page title',
    async (path, label) => {
      const harness = await RouterTestingHarness.create();

      await harness.navigateByUrl(`/${path}`);

      expect(TestBed.inject(Router).url).toBe(`/${path}`);
      expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toContain(label);
      expect(TestBed.inject(Title).getTitle()).toBe(`${label} · Switchyard Admin`);
    },
  );
});
