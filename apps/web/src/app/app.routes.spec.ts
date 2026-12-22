import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { UserDto } from '@jdevel/switchyard-common';
import { INITIAL_SESSION, provideSession } from './auth/auth.service';
import { routes } from './app.routes';
import { FAKE_PROJECT, provideFakeFlagsApi } from './flags/fake-flags-api';
import { INSTANCE_NAV, PROJECT_NAV } from './navigation';
import { PROJECT_MEMORY } from './projects/current-project';

const ADMIN = { id: 'user-1', email: 'admin@example.com' };

/** A `localStorage` stand-in holding `entries`. */
function memoryStorage(entries: Record<string, string> = {}) {
  const store = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
}

function configure({
  project = FAKE_PROJECT,
  remembered = {},
}: { project?: string | null; remembered?: Record<string, string> } = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(),
      provideHttpClientTesting(),
      // The pages load projects, flags and keys; these specs are about routing, not that data.
      provideFakeFlagsApi(0, { project }),
      { provide: PROJECT_MEMORY, useValue: memoryStorage(remembered) },
      provideSession(ADMIN),
    ],
  });
}

describe('routes', () => {
  afterEach(() => {
    const httpTesting = TestBed.inject(HttpTestingController);
    // The shell's sidebar checks the API's health once it renders.
    httpTesting.match('/api/health');
    httpTesting.verify();
  });

  it('opens the project you were in at the root', async () => {
    configure();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe(`/projects/${FAKE_PROJECT}/overview`);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toContain('Overview');
    expect(TestBed.inject(Title).getTitle()).toBe('Overview · Switchyard Admin');
  });

  it('opens the project remembered from an earlier visit', async () => {
    configure({ project: null, remembered: { 'switchyard.project': 'mobile-app' } });
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe('/projects/mobile-app/overview');
  });

  it('opens the first project by name when none was opened before', async () => {
    configure({ project: null });
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe('/projects/admin-console/overview');
  });

  it('sends a project that does not exist to the list of projects', async () => {
    configure();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/projects/no-such-project/flags');

    expect(TestBed.inject(Router).url).toBe('/projects');
  });

  it("sends an unknown page in a project to the project's overview", async () => {
    configure();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/projects/mobile-app/nowhere');

    expect(TestBed.inject(Router).url).toBe('/projects/mobile-app/overview');
  });

  it('sends old bookmarks from before projects to the last project', async () => {
    configure();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/flags');

    expect(TestBed.inject(Router).url).toBe(`/projects/${FAKE_PROJECT}/overview`);
  });

  it.each(PROJECT_NAV.map((item) => [item.path, item.label]))(
    'serves a project\'s %s page with the "%s" heading and page title',
    async (path, label) => {
      configure();
      const harness = await RouterTestingHarness.create();

      await harness.navigateByUrl(`/projects/mobile-app/${path}`);

      expect(TestBed.inject(Router).url).toBe(`/projects/mobile-app/${path}`);
      expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toContain(label);
      expect(TestBed.inject(Title).getTitle()).toBe(`${label} · Switchyard Admin`);
    },
  );

  it.each(INSTANCE_NAV.map((item) => [item.path, item.label]))(
    'serves /%s with the "%s" heading and page title',
    async (path, label) => {
      configure();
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

    await harness.navigateByUrl('/projects/web/flags?env=staging');

    expect(TestBed.inject(Router).url).toBe(
      '/sign-in?next=%2Fprojects%2Fweb%2Fflags%3Fenv%3Dstaging',
    );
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
        { provide: PROJECT_MEMORY, useValue: memoryStorage() },
        { provide: INITIAL_SESSION, useValue: undefined },
      ],
    });
  });

  it('asks the API who is signed in', async () => {
    const httpTesting = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();

    const navigation = harness.navigateByUrl('/projects');
    // The guard asks once the router gets to it.
    const me = await vi.waitFor(() => httpTesting.expectOne('/api/auth/me'));
    me.flush({ id: 'user-1', email: 'admin@example.com' } satisfies UserDto);
    await navigation;

    expect(TestBed.inject(Router).url).toBe('/projects');
  });
});

describe('the sign-in page when signed in', () => {
  beforeEach(() => {
    configure();
  });

  it('sends you on to the page you were going to', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/sign-in?next=%2Fsettings');

    expect(TestBed.inject(Router).url).toBe('/settings');
  });
});
