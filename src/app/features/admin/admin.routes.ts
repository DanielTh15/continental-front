import { Routes } from '@angular/router';
import { adminSectionGuard } from '../../core/auth/guards';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [adminSectionGuard('')],
    title: 'Resumen · POS Restaurante',
    loadComponent: () => import('./admin-home.page').then((m) => m.AdminHomePage),
  },
  {
    path: 'carta',
    canActivate: [adminSectionGuard('carta')],
    title: 'Carta · POS Restaurante',
    loadComponent: () => import('./menu/menu.page').then((m) => m.MenuPage),
  },
  {
    path: 'salon',
    canActivate: [adminSectionGuard('salon')],
    title: 'Salón · POS Restaurante',
    loadComponent: () => import('./floor/floor.page').then((m) => m.FloorPage),
  },
  {
    path: 'pedidos-qr',
    canActivate: [adminSectionGuard('pedidos-qr')],
    title: 'Pedidos por QR · POS Restaurante',
    loadComponent: () => import('./qr/qr-orders.page').then((m) => m.QrOrdersPage),
  },
  {
    path: 'domicilios-whatsapp',
    canActivate: [adminSectionGuard('domicilios-whatsapp')],
    title: 'Domicilios por WhatsApp · POS Restaurante',
    loadComponent: () => import('./delivery/delivery-link.page').then((m) => m.DeliveryLinkPage),
  },
  {
    path: 'codigos-descuento',
    canActivate: [adminSectionGuard('codigos-descuento')],
    title: 'Códigos de descuento · POS Restaurante',
    loadComponent: () => import('./discounts/discount-codes.page').then((m) => m.DiscountCodesPage),
  },
  {
    path: 'reservas',
    canActivate: [adminSectionGuard('reservas')],
    title: 'Ajustes de reservas · POS Restaurante',
    loadComponent: () =>
      import('./reservations/reservation-settings.page').then((m) => m.ReservationSettingsPage),
  },
  {
    path: 'puntos',
    canActivate: [adminSectionGuard('puntos')],
    title: 'Puntos Continental · POS Restaurante',
    loadComponent: () =>
      import('./loyalty/loyalty-settings.page').then((m) => m.LoyaltySettingsPage),
  },
  {
    path: 'medios-de-pago',
    canActivate: [adminSectionGuard('medios-de-pago')],
    title: 'Medios de pago · POS Restaurante',
    loadComponent: () =>
      import('./payments/payment-methods.page').then((m) => m.PaymentMethodsPage),
  },
  {
    path: 'usuarios',
    canActivate: [adminSectionGuard('usuarios')],
    title: 'Usuarios · POS Restaurante',
    loadComponent: () => import('./staff/staff.page').then((m) => m.StaffPage),
  },
  {
    path: 'caja',
    canActivate: [adminSectionGuard('caja')],
    title: 'Caja: turnos · POS Restaurante',
    loadComponent: () => import('./cash/cash-admin.page').then((m) => m.CashAdminPage),
  },
  {
    path: 'gastos-y-nomina',
    canActivate: [adminSectionGuard('gastos-y-nomina')],
    title: 'Gastos y nómina · POS Restaurante',
    loadComponent: () => import('../backoffice/backoffice.page').then((m) => m.BackofficePage),
  },
  {
    path: 'inventario',
    canActivate: [adminSectionGuard('inventario')],
    title: 'Inventario · POS Restaurante',
    loadComponent: () => import('./inventory/inventory.page').then((m) => m.InventoryPage),
  },
  {
    path: 'contingencia',
    canActivate: [adminSectionGuard('contingencia')],
    title: 'Modo contingencia · POS Restaurante',
    loadComponent: () => import('./contingency/contingency.page').then((m) => m.ContingencyPage),
  },
  {
    path: 'contingencia/:id',
    canActivate: [adminSectionGuard('contingencia')],
    title: 'Jornada en papel · POS Restaurante',
    loadComponent: () => import('./contingency/day.page').then((m) => m.ContingencyDayPage),
  },
  {
    path: 'ajustes',
    canActivate: [adminSectionGuard('ajustes')],
    title: 'Ajustes · POS Restaurante',
    loadComponent: () => import('./settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'apariencia',
    canActivate: [adminSectionGuard('apariencia')],
    title: 'Apariencia · POS Restaurante',
    loadComponent: () => import('./appearance.page').then((m) => m.AppearancePage),
  },
];
