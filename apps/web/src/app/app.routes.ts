import type { Routes } from '@angular/router';
import { redirectSignedIn, requireSignIn } from './auth/auth.guards';
import { Shell } from './shell/shell';

const title = (page: string) => `${page} · Switchyard Admin`;

/**
 * Everything but the sign-in page needs a session: signed-out visitors land on
 * `/sign-in`, and return to the page they asked for once signed in. Paths under the
 * shell match `NAV_GROUPS` in `navigation.ts`, which builds the sidebar and breadcrumbs.
 */
export const routes: Routes = [
  {
    path: 'sign-in',
    title: title('Sign in'),
    canActivate: [redirectSignedIn],
    loadComponent: () => import('./pages/sign-in/sign-in-page').then((m) => m.SignInPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [requireSignIn],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        title: title('Overview'),
        loadComponent: () => import('./pages/overview/overview-page').then((m) => m.OverviewPage),
      },
      {
        path: 'flags',
        title: title('Flags'),
        loadComponent: () => import('./pages/flags/flags-page').then((m) => m.FlagsPage),
      },
      {
        path: 'environments',
        title: title('Environments'),
        loadComponent: () =>
          import('./pages/environments/environments-page').then((m) => m.EnvironmentsPage),
      },
      {
        path: 'sdk-keys',
        title: title('SDK keys'),
        loadComponent: () => import('./pages/sdk-keys/sdk-keys-page').then((m) => m.SdkKeysPage),
      },
      {
        path: 'settings',
        title: title('Settings'),
        loadComponent: () => import('./pages/settings/settings-page').then((m) => m.SettingsPage),
      },
      { path: '**', redirectTo: 'overview' },
    ],
  },
];
