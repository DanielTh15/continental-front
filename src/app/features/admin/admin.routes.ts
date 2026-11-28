import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Resumen · POS Restaurante',
    loadComponent: () => import('./admin-home.page').then((m) => m.AdminHomePage),
  },
  {
    path: 'carta',
    title: 'Carta · POS Restaurante',
    loadComponent: () => import('./menu/menu.page').then((m) => m.MenuPage),
  },
  {
    path: 'usuarios',
    title: 'Usuarios · POS Restaurante',
    loadComponent: () => import('./staff/staff.page').then((m) => m.StaffPage),
  },
  {
    path: 'apariencia',
    title: 'Apariencia · POS Restaurante',
    loadComponent: () => import('./appearance.page').then((m) => m.AppearancePage),
  },
];
