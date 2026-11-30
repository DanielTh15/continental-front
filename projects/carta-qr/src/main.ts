import { isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CartaApp, DEV_THEME_PREVIEW } from './app/app';
import { themeFromQuery } from './app/theme';

// Solo en desarrollo: ?fondo=oscura&color=verde prueba una variante sin guardarla (gana sobre la de
// la API). En producción la apariencia sale únicamente de lo que eligió el administrador.
const preview = isDevMode() ? themeFromQuery(location.search) : null;

bootstrapApplication(CartaApp, {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: DEV_THEME_PREVIEW, useValue: preview },
  ],
}).catch((err: unknown) => console.error(err));
