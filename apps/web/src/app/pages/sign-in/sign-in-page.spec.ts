import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { UserDto } from '@jdevel/switchyard-common';
import { routes } from '../../app.routes';
import { provideSession } from '../../auth/auth.service';
import { provideFakeFlagsApi } from '../../flags/fake-flags-api';

const ADMIN: UserDto = { id: 'user-1', email: 'admin@example.com' };

describe('SignInPage', () => {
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

  afterEach(() => httpTesting.verify());

  async function open(url = '/sign-in') {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    // Answer the footer's health check, or the page never settles for whenStable().
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    const host: HTMLElement = harness.routeNativeElement!;
    const input = (name: string) => host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    const type = async (name: string, value: string) => {
      input(name).value = value;
      input(name).dispatchEvent(new Event('input'));
      await harness.fixture.whenStable();
    };
    const submit = async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit'));
      await harness.fixture.whenStable();
    };
    return { harness, host, input, type, submit };
  }

  it('asks for the email and password, named for password managers', async () => {
    const { host, input } = await open();

    expect(host.querySelector('h1')?.textContent).toContain('Sign in');
    expect(input('email').getAttribute('autocomplete')).toBe('username');
    expect(input('password').getAttribute('autocomplete')).toBe('current-password');
    expect(input('password').type).toBe('password');
  });

  it('shows and hides the password', async () => {
    const { harness, host, input } = await open();
    const toggle = host.querySelector<HTMLButtonElement>('.password__toggle')!;

    toggle.click();
    await harness.fixture.whenStable();
    expect(input('password').type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');

    toggle.click();
    await harness.fixture.whenStable();
    expect(input('password').type).toBe('password');
  });

  it('asks for both fields before sending anything', async () => {
    const { host, submit } = await open();

    await submit();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'Enter your email and password.',
    );
  });

  it("shows the API's answer to a wrong password, on both fields", async () => {
    const { harness, host, input, type, submit } = await open();
    await type('email', 'admin@example.com');
    await type('password', 'not the password');

    await submit();
    httpTesting
      .expectOne('/api/auth/sign-in')
      .flush(
        { statusCode: 401, message: 'Wrong email or password.' },
        { status: 401, statusText: 'Unauthorized' },
      );

    // Signing in is a promise the page awaits: wait for its answer to render.
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(host.querySelector('[role="alert"]')?.textContent).toContain(
        'Wrong email or password.',
      );
    });
    expect(input('email').getAttribute('aria-invalid')).toBe('true');
    expect(input('password').getAttribute('aria-invalid')).toBe('true');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('signs in and returns to the page asked for', async () => {
    const { type, submit } = await open('/sign-in?next=%2Fsettings');
    await type('email', ' admin@example.com ');
    await type('password', 'correct horse battery staple');

    await submit();
    const request = httpTesting.expectOne({ method: 'POST', url: '/api/auth/sign-in' });
    expect(request.request.body).toEqual({
      email: 'admin@example.com',
      password: 'correct horse battery staple',
    });
    request.flush(ADMIN);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/settings'));
  });
});
