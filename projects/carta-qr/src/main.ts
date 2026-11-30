import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CartaApp } from './app/app';
import { applyCartaTheme, themeFromQuery } from './app/theme';

// Variante pedida por la dirección: se aplica antes de pintar la carta.
const preview = themeFromQuery(location.search);
if (preview) applyCartaTheme(document.documentElement, preview);

bootstrapApplication(CartaApp, { providers: [provideBrowserGlobalErrorListeners()] }).catch(
  (err: unknown) => console.error(err),
);
