import { Routes } from '@angular/router';

export const SUPER_ROUTES: Routes = [
  {
    path: '',
    title: 'Restaurantes · POS Restaurante',
    loadComponent: () => import('./tenants.page').then((m) => m.TenantsPage),
  },
];
