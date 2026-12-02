import { Routes } from '@angular/router';
import {
  accountReadyGuard,
  authGuard,
  guestGuard,
  homeRedirectGuard,
  roleGuard,
} from './core/auth/guards';

/**
 * Cada zona se carga solo cuando se visita: el celular del mesero no descarga Administración.
 * Los guards solo evitan pantallas inútiles: la API revisa el permiso en cada petición.
 */
export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · POS Restaurante',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'estado',
    title: 'Estado del sistema · POS Restaurante',
    loadComponent: () => import('./features/system-status/status.page').then((m) => m.StatusPage),
  },
  {
    path: 'cambiar-clave',
    title: 'Cambiar clave · POS Restaurante',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password.page').then((m) => m.ChangePasswordPage),
  },
  {
    path: 'sin-permiso',
    title: 'Sin permiso · POS Restaurante',
    loadComponent: () => import('./features/auth/notice.pages').then((m) => m.ForbiddenPage),
  },
  {
    path: 'restaurante-desactivado',
    title: 'Restaurante desactivado · POS Restaurante',
    canActivate: [authGuard],
    loadComponent: () => import('./features/auth/notice.pages').then((m) => m.TenantInactivePage),
  },
  {
    // La cocina va a pantalla completa, sin la barra de navegación.
    path: 'cocina',
    title: 'Cocina · POS Restaurante',
    canActivate: [authGuard, accountReadyGuard, roleGuard(['COCINA', 'CAJERO', 'ADMIN'])],
    loadComponent: () =>
      import('./features/kitchen/kitchen-home.page').then((m) => m.KitchenHomePage),
  },
  {
    path: '',
    canActivate: [authGuard, accountReadyGuard],
    loadComponent: () => import('./shell/app-shell').then((m) => m.AppShell),
    children: [
      { path: '', pathMatch: 'full', canActivate: [homeRedirectGuard], children: [] },
      {
        path: 'super',
        canActivate: [roleGuard(['SUPER_ADMIN'])],
        loadChildren: () => import('./features/super/super.routes').then((m) => m.SUPER_ROUTES),
      },
      {
        path: 'admin',
        canActivate: [roleGuard(['ADMIN'], { support: true })],
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
      {
        path: 'caja',
        title: 'Caja · POS Restaurante',
        canActivate: [roleGuard(['CAJERO', 'ADMIN'])],
        loadComponent: () => import('./features/cash/cash-home.page').then((m) => m.CashHomePage),
      },
      {
        path: 'domicilios',
        title: 'Domicilios · POS Restaurante',
        canActivate: [roleGuard(['CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/cash/deliveries.page').then((m) => m.DeliveriesPage),
      },
      {
        path: 'caja/gastos',
        title: 'Gastos · POS Restaurante',
        canActivate: [roleGuard(['CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/cash/expenses.page').then((m) => m.CashExpensesPage),
      },
      {
        path: 'caja/puntos',
        title: 'Puntos Continental · POS Restaurante',
        canActivate: [roleGuard(['CAJERO', 'ADMIN'])],
        loadComponent: () => import('./features/cash/points.page').then((m) => m.PointsPage),
      },
      {
        path: 'mesas',
        title: 'Mesas · POS Restaurante',
        canActivate: [roleGuard(['MESERO', 'CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/waiter/tables-home.page').then((m) => m.TablesHomePage),
      },
      {
        path: 'reservas',
        title: 'Reservas · POS Restaurante',
        canActivate: [roleGuard(['MESERO', 'CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/reservations/reservations.page').then((m) => m.ReservationsPage),
      },
      {
        path: 'mesas/carta',
        title: 'Carta · POS Restaurante',
        canActivate: [roleGuard(['MESERO', 'CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/waiter/waiter-menu.page').then((m) => m.WaiterMenuPage),
      },
      {
        path: 'mesas/pedido/:id',
        title: 'Pedido · POS Restaurante',
        canActivate: [roleGuard(['MESERO', 'CAJERO', 'ADMIN'])],
        loadComponent: () =>
          import('./features/waiter/order-detail.page').then((m) => m.OrderDetailPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
