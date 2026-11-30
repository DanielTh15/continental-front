import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CartaApp } from './app/app';

bootstrapApplication(CartaApp, { providers: [provideBrowserGlobalErrorListeners()] }).catch(
  (err: unknown) => console.error(err),
);
