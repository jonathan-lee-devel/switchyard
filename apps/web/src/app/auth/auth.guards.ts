import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService, safeReturnUrl, signInUrl } from './auth.service';

/** Lets signed-in users through; sends everyone else to sign in, and back here afterwards. */
export const requireSignIn: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.currentUser()) ? true : router.parseUrl(signInUrl(state.url));
};

/** The sign-in page has nothing to offer someone signed in: send them where they were going. */
export const redirectSignedIn: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!(await auth.currentUser())) {
    return true;
  }
  return router.parseUrl(safeReturnUrl(route.queryParamMap.get('next')));
};
