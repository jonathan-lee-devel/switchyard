import type { Routes } from '@angular/router';
import { redirectSignedIn, requireSignIn } from './auth/auth.guards';
import { openLastProject, openProject } from './projects/project-guards';
import { Shell } from './shell/shell';

const title = (page: string) => `${page} · Switchyard Admin`;

/**
 * Everything but the sign-in page needs a session: signed-out visitors land on
 * `/sign-in`, and return to the page they asked for once signed in. A project's pages
 * live under `/projects/:project`, and the root opens the project you were last in.
 * Paths under the shell match `PROJECT_NAV` and `INSTANCE_NAV` in `navigation.ts`, which
 * build the sidebar and breadcrumbs.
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
      // Never shown: the guard always sends you on.
      { path: '', pathMatch: 'full', canActivate: [openLastProject], children: [] },
      {
        path: 'projects',
        title: title('Projects'),
        loadComponent: () => import('./pages/projects/projects-page').then((m) => m.ProjectsPage),
      },
      {
        path: 'projects/:project',
        canActivate: [openProject],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'overview' },
          {
            path: 'overview',
            title: title('Overview'),
            loadComponent: () =>
              import('./pages/overview/overview-page').then((m) => m.OverviewPage),
          },
          {
            path: 'flags',
            title: title('Flags'),
            loadComponent: () => import('./pages/flags/flags-page').then((m) => m.FlagsPage),
          },
          {
            path: 'user-attributes',
            title: title('User attributes'),
            loadComponent: () =>
              import('./pages/user-attributes/user-attributes-page').then(
                (m) => m.UserAttributesPage,
              ),
          },
          {
            path: 'environments',
            title: title('Environments'),
            loadComponent: () =>
              import('./pages/environments/environments-page').then((m) => m.EnvironmentsPage),
          },
          { path: '**', redirectTo: 'overview' },
        ],
      },
      {
        path: 'settings',
        title: title('Settings'),
        loadComponent: () => import('./pages/settings/settings-page').then((m) => m.SettingsPage),
      },
      // Old bookmarks such as /flags, from before projects, land in the last project.
      { path: '**', redirectTo: '' },
    ],
  },
];
