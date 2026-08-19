import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors, withXsrfConfiguration, HttpInterceptorFn } from '@angular/common/http';

import { routes } from './app.routes';
import { SessionStore } from './features/auth/session-store';

export const AUTH_XSRF_CONFIG = { cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' } as const;
const withCredentials: HttpInterceptorFn = (request, next) => next(request.clone({ withCredentials: true }));

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([withCredentials]),
      withXsrfConfiguration(AUTH_XSRF_CONFIG),
    ),
    provideAppInitializer(() => inject(SessionStore).bootstrap()),
  ],
};
