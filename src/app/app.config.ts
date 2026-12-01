import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  type ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthStore } from './core/auth/auth.store';
import { ThemeService } from './core/theme/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    // Sin red la app abre igual (archivos guardados en el equipo) y el mesero ve su carta y sus mesas.
    // La demo en el navegador no lo usa: allí no hay servidor.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && !('__DEMO_DATA__' in globalThis),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    // Antes de mostrar la primera pantalla: aplicar el tema y recuperar la sesión (cookie del refresh).
    provideAppInitializer(() => {
      inject(ThemeService);
      return inject(AuthStore).restore();
    }),
  ],
};
