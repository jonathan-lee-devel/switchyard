import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, type Provider, inject, signal } from '@angular/core';
import type { SignInDto, UserDto } from '@jdevel/switchyard-common';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../flags/http-flags-api';

/** Where signed-out visitors land. */
export const SIGN_IN_PATH = '/sign-in';

/** Where a sign-in goes when it has no page to return to: the project opened last. */
export const HOME_PATH = '/';

/**
 * Loads a URL as a new page, which drops everything the admin holds in memory: what a
 * session showed doesn't outlive it. Tests replace it, since jsdom can't navigate.
 */
export const LOAD_PAGE = new InjectionToken<(url: string) => void>('LoadPage', {
  providedIn: 'root',
  factory: () => {
    const location = inject(DOCUMENT).location;
    return (url: string) => location.assign(url);
  },
});

/**
 * The session as the app starts: unknown (`undefined`) until `GET /api/auth/me`
 * answers. Tests start signed in or out with `provideSession()`.
 */
export const INITIAL_SESSION = new InjectionToken<UserDto | null | undefined>('InitialSession', {
  providedIn: 'root',
  factory: () => undefined,
});

/** For tests: start signed in as `user`, or signed out with `null`. */
export function provideSession(user: UserDto | null): Provider {
  return { provide: INITIAL_SESSION, useValue: user };
}

/** The sign-in page, returning to `returnUrl` afterwards when there is somewhere to return to. */
export function signInUrl(returnUrl?: string): string {
  const back = returnUrl ? safeReturnUrl(returnUrl) : HOME_PATH;
  return back === HOME_PATH ? SIGN_IN_PATH : `${SIGN_IN_PATH}?next=${encodeURIComponent(back)}`;
}

/**
 * A `next` parameter that is safe to follow: a path in this app. Anything else, such
 * as `//evil.example` or `https://…`, would turn the sign-in page into an open redirect.
 */
export function safeReturnUrl(next: string | null | undefined): string {
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return HOME_PATH;
  }
  return next === '/' || next.startsWith(SIGN_IN_PATH) ? HOME_PATH : next;
}

/**
 * Who is signed in to the admin, over the API's session cookie. The cookie is
 * `HttpOnly`, so the app never sees it: it asks `GET /api/auth/me` instead.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly loadPage = inject(LOAD_PAGE);

  private readonly session = signal(inject(INITIAL_SESSION));
  private pending: Promise<UserDto | null> | undefined;

  /** The signed-in user, `null` when signed out, `undefined` until known. */
  readonly user = this.session.asReadonly();

  /**
   * The signed-in user, or `null`, asking the API the first time. When the API can't
   * be reached the answer is `null` but isn't kept, so the next navigation asks again.
   */
  currentUser(): Promise<UserDto | null> {
    const known = this.session();
    if (known !== undefined) {
      return Promise.resolve(known);
    }
    this.pending ??= firstValueFrom(this.http.get<UserDto>('/api/auth/me'))
      .then(
        (user) => {
          this.session.set(user);
          return user;
        },
        (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.session.set(null);
          }
          return null;
        },
      )
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  /** Signs in with a password. Fails with the API's message, such as "Wrong email or password." */
  async signIn(email: string, password: string): Promise<UserDto> {
    const body: SignInDto = { email, password };
    try {
      const user = await firstValueFrom(this.http.post<UserDto>('/api/auth/sign-in', body));
      this.session.set(user);
      return user;
    } catch (error) {
      throw new Error(apiErrorMessage(error), { cause: error });
    }
  }

  /** Ends the session and reloads on the sign-in page, even if the API couldn't be told. */
  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>('/api/auth/sign-out', null));
    } catch {
      // The cookie may outlive a failed sign-out, but this browser leaves the admin anyway.
    } finally {
      this.session.set(null);
      this.loadPage(SIGN_IN_PATH);
    }
  }

  /** The API refused a request for want of a session: sign in again, then return to `url`. */
  sessionExpired(url: string): void {
    if (this.session() === null) {
      return;
    }
    this.session.set(null);
    this.loadPage(signInUrl(url));
  }
}
