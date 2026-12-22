import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideSwitchyard } from '@jdevel/switchyard-angular-client-sdk';
import { routes } from './app.routes';
import { SWITCHYARD_API_URL, SWITCHYARD_SDK_KEY } from './switchyard';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideClientHydration(withEventReplay()),
    provideSwitchyard({
      sdkKey: SWITCHYARD_SDK_KEY,
      baseUrl: SWITCHYARD_API_URL,
      context: { userId: 'user-1' },
    }),
  ],
};
