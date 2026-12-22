import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { UserDto } from '@jdevel/switchyard-common';
import {
  AuthService,
  INITIAL_SESSION,
  LOAD_PAGE,
  provideSession,
  safeReturnUrl,
  signInUrl,
} from './auth.service';

const ADMIN: UserDto = { id: 'user-1', email: 'admin@example.com' };

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let loadPage: ReturnType<typeof vi.fn<(url: string) => void>>;

  function setUp(session?: UserDto | null) {
    loadPage = vi.fn<(url: string) => void>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOAD_PAGE, useValue: loadPage },
        session === undefined
          ? { provide: INITIAL_SESSION, useValue: undefined }
          : provideSession(session),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  }

  afterEach(() => http.verify());

  describe('currentUser', () => {
    beforeEach(() => setUp());

    it('asks the API once, and keeps the answer', async () => {
      const first = auth.currentUser();
      const second = auth.currentUser();
      http.expectOne({ method: 'GET', url: '/api/auth/me' }).flush(ADMIN);

      expect(await first).toEqual(ADMIN);
      expect(await second).toEqual(ADMIN);
      expect(await auth.currentUser()).toEqual(ADMIN);
      expect(auth.user()).toEqual(ADMIN);
    });

    it('is null without a session', async () => {
      const user = auth.currentUser();
      http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(await user).toBeNull();
      expect(auth.user()).toBeNull();
    });

    it('asks again next time when the API could not be reached', async () => {
      const user = auth.currentUser();
      http.expectOne('/api/auth/me').flush(null, { status: 502, statusText: 'Bad Gateway' });
      expect(await user).toBeNull();
      expect(auth.user()).toBeUndefined();

      const retry = auth.currentUser();
      http.expectOne('/api/auth/me').flush(ADMIN);
      expect(await retry).toEqual(ADMIN);
    });
  });

  describe('signIn', () => {
    beforeEach(() => setUp(null));

    it('posts the credentials and keeps the user', async () => {
      const signedIn = auth.signIn('admin@example.com', 'secret password');
      const request = http.expectOne({ method: 'POST', url: '/api/auth/sign-in' });
      expect(request.request.body).toEqual({
        email: 'admin@example.com',
        password: 'secret password',
      });
      request.flush(ADMIN);

      expect(await signedIn).toEqual(ADMIN);
      expect(auth.user()).toEqual(ADMIN);
    });

    it("fails with the API's message", async () => {
      const signedIn = auth.signIn('admin@example.com', 'wrong');
      http
        .expectOne('/api/auth/sign-in')
        .flush(
          { statusCode: 401, message: 'Wrong email or password.' },
          { status: 401, statusText: 'Unauthorized' },
        );

      await expect(signedIn).rejects.toThrow('Wrong email or password.');
      expect(auth.user()).toBeNull();
    });
  });

  describe('signOut', () => {
    beforeEach(() => setUp(ADMIN));

    it('ends the session and reloads on the sign-in page', async () => {
      const signedOut = auth.signOut();
      http.expectOne({ method: 'POST', url: '/api/auth/sign-out' }).flush(null);
      await signedOut;

      expect(auth.user()).toBeNull();
      expect(loadPage).toHaveBeenCalledWith('/sign-in');
    });

    it('leaves even when the API could not be told', async () => {
      const signedOut = auth.signOut();
      http.expectOne('/api/auth/sign-out').flush(null, { status: 502, statusText: 'Bad Gateway' });
      await signedOut;

      expect(loadPage).toHaveBeenCalledWith('/sign-in');
    });
  });

  describe('sessionExpired', () => {
    beforeEach(() => setUp(ADMIN));

    it('reloads on the sign-in page, once, to return to the page afterwards', () => {
      auth.sessionExpired('/flags');
      auth.sessionExpired('/flags');

      expect(auth.user()).toBeNull();
      expect(loadPage).toHaveBeenCalledExactlyOnceWith('/sign-in?next=%2Fflags');
    });
  });
});

describe('safeReturnUrl', () => {
  it('follows paths in the admin', () => {
    expect(safeReturnUrl('/flags?env=staging')).toBe('/flags?env=staging');
  });

  it.each([
    null,
    undefined,
    '',
    '/',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/sign-in',
  ])('goes home, to the last project, for %j', (next) => {
    expect(safeReturnUrl(next)).toBe('/');
  });
});

describe('signInUrl', () => {
  it('adds the page to return to, unless it is home', () => {
    expect(signInUrl('/settings')).toBe('/sign-in?next=%2Fsettings');
    expect(signInUrl('/projects/web/flags')).toBe('/sign-in?next=%2Fprojects%2Fweb%2Fflags');
    expect(signInUrl('/')).toBe('/sign-in');
    expect(signInUrl()).toBe('/sign-in');
  });
});
