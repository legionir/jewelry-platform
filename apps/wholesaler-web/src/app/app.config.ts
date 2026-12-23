import { importProvidersFrom } from '@angular/core';
import type { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideSubscriptionBanner, SUBSCRIPTION_AUTH_SOURCE } from '@jip/subscription-banner';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding()),
    importProvidersFrom(NoopAnimationsModule),
      { provide: SUBSCRIPTION_AUTH_SOURCE, useExisting: AuthService },
    provideSubscriptionBanner(environment.apiBaseUrl),
  ],
};
