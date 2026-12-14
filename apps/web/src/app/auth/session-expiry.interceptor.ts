import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * When the API answers 401 the session is over (expired, or signed out elsewhere):
 * go to the sign-in page, and come back to this page afterwards. The auth endpoints
 * answer 401 as part of their job, so they are left to their callers.
 */
export const sessionExpiryInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 401 &&
          !request.url.startsWith('/api/auth/')
        ) {
          auth.sessionExpired(router.url);
        }
      },
    }),
  );
};
