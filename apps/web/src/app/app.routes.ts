import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Switchyard · Free, self-hosted feature flags for Angular',
    loadComponent: () => import('./landing/landing-page').then((m) => m.LandingPage),
  },
  { path: '**', redirectTo: '' },
];
