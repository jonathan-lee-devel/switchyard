import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { UserDto } from '@switchyard/common';
import { INITIAL_SESSION, provideSession } from './auth/auth.service';
import { routes } from './app.routes';
import { NAV_GROUPS } from './navigation';
import { provideFakeFlagsApi } from './flags/fake-flags-api';

const ADMIN = { id: 'user-1', email: 'admin@example.com' };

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
        provideSession(ADMIN),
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

describe('routes when signed out', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeFlagsApi(),
        provideSession(null),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // The sign-in page shows the API's health below the form.
    httpTesting.match('/api/health');
    httpTesting.verify();
  });

  it('sends the root to the sign-in page', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Sign in');
    expect(TestBed.inject(Title).getTitle()).toBe('Sign in · Switchyard Admin');
  });

  it('sends any other page to the sign-in page, to return there afterwards', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/flags?env=staging');

    expect(TestBed.inject(Router).url).toBe('/sign-in?next=%2Fflags%3Fenv%3Dstaging');
  });
});

describe('routes before the session is known', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeFlagsApi(),
        { provide: INITIAL_SESSION, useValue: undefined },
      ],
    });
  });

  it('asks the API who is signed in', async () => {
    const httpTesting = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();

    const navigation = harness.navigateByUrl('/overview');
    // The guard asks once the router gets to it.
    const me = await vi.waitFor(() => httpTesting.expectOne('/api/auth/me'));
    me.flush({ id: 'user-1', email: 'admin@example.com' } satisfies UserDto);
    await navigation;

    expect(TestBed.inject(Router).url).toBe('/overview');
  });
});

describe('the sign-in page when signed in', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeFlagsApi(),
        provideSession(ADMIN),
      ],
    });
  });

  it('sends you on to the page you were going to', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/sign-in?next=%2Fsettings');

    expect(TestBed.inject(Router).url).toBe('/settings');
  });
});
