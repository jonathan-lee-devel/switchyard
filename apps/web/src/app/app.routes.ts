import type { Routes } from '@angular/router';
import { Shell } from './shell/shell';

const title = (page: string) => `${page} · Switchyard Admin`;

/** Paths match `NAV_GROUPS` in `navigation.ts`, which builds the sidebar and breadcrumbs. */
export const routes: Routes = [
  {
    path: '',
    component: Shell,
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
