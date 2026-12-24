import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Switchyard · Free, self-hosted feature flags for Angular',
    loadComponent: () => import('./landing/landing-page').then((m) => m.LandingPage),
  },
  {
    path: 'docs/angular',
    title: 'Angular SDK · Switchyard docs',
    loadComponent: () => import('./docs/angular-sdk-page').then((m) => m.AngularSdkPage),
  },
  {
    path: 'docs/self-hosting',
    title: 'Self-hosting · Switchyard docs',
    loadComponent: () => import('./docs/self-hosting-page').then((m) => m.SelfHostingPage),
  },
  { path: 'docs', pathMatch: 'full', redirectTo: 'docs/angular' },
  { path: '**', redirectTo: '' },
];
