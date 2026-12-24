import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, provideSession } from '../auth/auth.service';
import { HealthStatus, type HealthResponseDto } from '@jdevel/switchyard-common';
import { routes } from '../app.routes';
import { FAKE_PROJECT, provideFakeFlagsApi } from '../flags/fake-flags-api';
import { PROJECT_MEMORY } from '../projects/current-project';

const FLAGS_URL = `/projects/${FAKE_PROJECT}/flags`;
const OVERVIEW_URL = `/projects/${FAKE_PROJECT}/overview`;

async function openAt(url: string) {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const host: HTMLElement = harness.fixture.nativeElement;
  return { harness, host };
}

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | undefined | null): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

const ADMIN = { id: 'user-1', email: 'admin@example.com' };

describe('Shell', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The flags page loads flags; these specs are about the shell, not that data.
        provideFakeFlagsApi(),
        { provide: PROJECT_MEMORY, useValue: null },
        provideSession(ADMIN),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('lists every section in the sidebar and marks the current one', async () => {
    const { host } = await openAt(FLAGS_URL);
    httpTesting.expectOne('/api/health');

    const links = [...host.querySelectorAll<HTMLAnchorElement>('a.nav__item')];
    const current = host.querySelector('.nav__item[aria-current="page"]');

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Overview',
      'Flags',
      'User attributes',
      'Environments',
      'Projects',
      'Settings',
    ]);
    expect(links[1]?.getAttribute('href')).toBe(FLAGS_URL);
    expect(current?.textContent?.trim()).toBe('Flags');
    expect(current?.classList).toContain('nav__item--active');
    // Project URLs start with /projects, but the Projects page is not where you are.
    expect(host.querySelectorAll('.nav__item--active')).toHaveLength(1);
  });

  it('shows where you are in the breadcrumbs', async () => {
    const { host } = await openAt('/settings');
    httpTesting.expectOne('/api/health');

    const crumbs = [...host.querySelectorAll('.crumbs li')].map((li) => li.textContent?.trim());

    expect(crumbs).toEqual(['Instance', 'Settings']);
  });

  it("starts a project page's breadcrumbs with the project's name", async () => {
    const { harness, host } = await openAt(FLAGS_URL);
    // Answer the health check, or the app never settles for whenStable().
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await harness.fixture.whenStable();

    const crumbs = [...host.querySelectorAll('.crumbs li')].map((li) => li.textContent?.trim());

    expect(crumbs).toEqual(['Checkout Web', 'Flags']);
  });

  it('shows the project switcher, keeping the open project on instance pages', async () => {
    const { harness, host } = await openAt('/projects');
    // Answer the health check, or the app never settles for whenStable().
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await harness.fixture.whenStable();

    expect(host.querySelector('.switcher__name')?.textContent?.trim()).toBe('Checkout Web');
    expect(host.querySelector('.nav__list[aria-label="Project"]')).not.toBeNull();
    expect(text(host.querySelector('.nav__item--active'))).toBe('Projects');
  });

  it('reports the API status and uptime in the sidebar', async () => {
    const { harness, host } = await openAt(OVERVIEW_URL);
    const body: HealthResponseDto = {
      status: HealthStatus.Ok,
      service: 'api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: 3 * 3_600 + 12 * 60,
    };

    httpTesting.expectOne('/api/health').flush(body);
    await harness.fixture.whenStable();

    const status = host.querySelector('.sidebar [role="status"]')?.textContent ?? '';
    expect(status).toContain('API ok');
    expect(status).toContain('up 3h 12m');
  });

  it('says so when the API is unreachable', async () => {
    const { harness, host } = await openAt(OVERVIEW_URL);

    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await harness.fixture.whenStable();

    expect(host.querySelector('.sidebar [role="status"]')?.textContent).toContain(
      'API unreachable',
    );
  });

  it('opens the menu drawer, and closes it on Escape or after navigating', async () => {
    const { harness, host } = await openAt(OVERVIEW_URL);
    // Answer the health check, or the app never settles for whenStable().
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    const menuButton = host.querySelector<HTMLButtonElement>('.menu-button');
    const shell = () => host.querySelector('.shell');

    menuButton?.click();
    await harness.fixture.whenStable();
    expect(menuButton?.getAttribute('aria-expanded')).toBe('true');
    expect(shell()?.classList).toContain('shell--nav-open');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await harness.fixture.whenStable();
    expect(menuButton?.getAttribute('aria-expanded')).toBe('false');

    menuButton?.click();
    await harness.fixture.whenStable();
    await harness.navigateByUrl(FLAGS_URL);
    expect(shell()?.classList).not.toContain('shell--nav-open');
  });

  it('closes the menu drawer from its own button, and hands focus back to the menu button', async () => {
    const { harness, host } = await openAt(OVERVIEW_URL);
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    const menuButton = host.querySelector<HTMLButtonElement>('.menu-button')!;
    // Hidden at the test DOM's desktop width, so it can't really take focus here.
    const focus = vi.spyOn(menuButton, 'focus');

    menuButton.click();
    await harness.fixture.whenStable();
    host.querySelector<HTMLButtonElement>('.sidebar [aria-label="Close menu"]')?.click();
    await harness.fixture.whenStable();

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(focus).toHaveBeenCalledOnce();
  });

  it('signs out from the sidebar, under Instance', async () => {
    const { host } = await openAt(OVERVIEW_URL);
    httpTesting.expectOne('/api/health');
    const signOut = vi.spyOn(TestBed.inject(AuthService), 'signOut').mockResolvedValue();

    const button = host.querySelector<HTMLButtonElement>('.nav__sign-out');
    button?.click();

    expect(button?.textContent?.trim()).toBe('Sign out');
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe('Shell before any project is open', () => {
  it('lists only the instance pages', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeFlagsApi(0, { project: null }),
        { provide: PROJECT_MEMORY, useValue: null },
        provideSession(ADMIN),
      ],
    });
    const { host } = await openAt('/projects');
    TestBed.inject(HttpTestingController).expectOne('/api/health');

    const links = [...host.querySelectorAll<HTMLAnchorElement>('a.nav__item')];

    expect(links.map((link) => link.textContent?.trim())).toEqual(['Projects', 'Settings']);
    expect(host.querySelector('app-project-switcher')).toBeNull();
  });
});
