import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, provideSession } from '../auth/auth.service';
import { HealthStatus, type HealthResponseDto } from '@switchyard/common';
import { routes } from '../app.routes';
import { provideFakeFlagsApi } from '../flags/fake-flags-api';

async function openAt(url: string) {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const host: HTMLElement = harness.fixture.nativeElement;
  return { harness, host };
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
        provideSession(ADMIN),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('lists every section in the sidebar and marks the current one', async () => {
    const { host } = await openAt('/flags');
    httpTesting.expectOne('/api/health');

    const links = [...host.querySelectorAll<HTMLAnchorElement>('a.nav__item')];
    const current = host.querySelector('.nav__item[aria-current="page"]');

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Overview',
      'Flags',
      'Environments',
      'SDK keys',
      'Settings',
    ]);
    expect(current?.textContent?.trim()).toBe('Flags');
    expect(current?.classList).toContain('nav__item--active');
  });

  it('shows where you are in the breadcrumbs', async () => {
    const { host } = await openAt('/settings');
    httpTesting.expectOne('/api/health');

    const crumbs = [...host.querySelectorAll('.crumbs li')].map((li) => li.textContent?.trim());

    expect(crumbs).toEqual(['System', 'Settings']);
  });

  it('reports the API status and uptime in the sidebar', async () => {
    const { harness, host } = await openAt('/overview');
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
    const { harness, host } = await openAt('/overview');

    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await harness.fixture.whenStable();

    expect(host.querySelector('.sidebar [role="status"]')?.textContent).toContain(
      'API unreachable',
    );
  });

  it('opens the menu drawer, and closes it on Escape or after navigating', async () => {
    const { harness, host } = await openAt('/overview');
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
    await harness.navigateByUrl('/flags');
    expect(shell()?.classList).not.toContain('shell--nav-open');
  });

  it('signs out from the sidebar, under System', async () => {
    const { host } = await openAt('/overview');
    httpTesting.expectOne('/api/health');
    const signOut = vi.spyOn(TestBed.inject(AuthService), 'signOut').mockResolvedValue();

    const button = host.querySelector<HTMLButtonElement>('.nav__sign-out');
    button?.click();

    expect(button?.textContent?.trim()).toBe('Sign out');
    expect(signOut).toHaveBeenCalledOnce();
  });
});
