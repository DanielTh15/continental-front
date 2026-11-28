import { Routes } from '@angular/router';

/** Cada zona se carga solo cuando se visita (el celular del mesero no descarga Administración). */
export const routes: Routes = [
  {
    path: '',
    title: 'Estado del sistema · POS Restaurante',
    loadComponent: () => import('./features/system-status/status.page').then((m) => m.StatusPage),
  },
  { path: '**', redirectTo: '' },
];
