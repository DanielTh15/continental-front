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
    path: 'salon',
    title: 'Salón · POS Restaurante',
    loadComponent: () => import('./floor/floor.page').then((m) => m.FloorPage),
  },
  {
    path: 'pedidos-qr',
    title: 'Pedidos por QR · POS Restaurante',
    loadComponent: () => import('./qr/qr-orders.page').then((m) => m.QrOrdersPage),
  },
  {
    path: 'domicilios-whatsapp',
    title: 'Domicilios por WhatsApp · POS Restaurante',
    loadComponent: () => import('./delivery/delivery-link.page').then((m) => m.DeliveryLinkPage),
  },
  {
    path: 'codigos-descuento',
    title: 'Códigos de descuento · POS Restaurante',
    loadComponent: () => import('./discounts/discount-codes.page').then((m) => m.DiscountCodesPage),
  },
  {
    path: 'reservas',
    title: 'Ajustes de reservas · POS Restaurante',
    loadComponent: () =>
      import('./reservations/reservation-settings.page').then((m) => m.ReservationSettingsPage),
  },
  {
    path: 'puntos',
    title: 'Puntos Continental · POS Restaurante',
    loadComponent: () =>
      import('./loyalty/loyalty-settings.page').then((m) => m.LoyaltySettingsPage),
  },
  {
    path: 'medios-de-pago',
    title: 'Medios de pago · POS Restaurante',
    loadComponent: () =>
      import('./payments/payment-methods.page').then((m) => m.PaymentMethodsPage),
  },
  {
    path: 'usuarios',
    title: 'Usuarios · POS Restaurante',
    loadComponent: () => import('./staff/staff.page').then((m) => m.StaffPage),
  },
  {
    path: 'caja',
    title: 'Caja: turnos · POS Restaurante',
    loadComponent: () => import('./cash/cash-admin.page').then((m) => m.CashAdminPage),
  },
  {
    path: 'gastos-y-nomina',
    title: 'Gastos y nómina · POS Restaurante',
    loadComponent: () => import('../backoffice/backoffice.page').then((m) => m.BackofficePage),
  },
  {
    path: 'inventario',
    title: 'Inventario · POS Restaurante',
    loadComponent: () => import('./inventory/inventory.page').then((m) => m.InventoryPage),
  },
  {
    path: 'contingencia',
    title: 'Modo contingencia · POS Restaurante',
    loadComponent: () => import('./contingency/contingency.page').then((m) => m.ContingencyPage),
  },
  {
    path: 'contingencia/:id',
    title: 'Jornada en papel · POS Restaurante',
    loadComponent: () => import('./contingency/day.page').then((m) => m.ContingencyDayPage),
  },
  {
    path: 'ajustes',
    title: 'Ajustes · POS Restaurante',
    loadComponent: () => import('./settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'apariencia',
    title: 'Apariencia · POS Restaurante',
    loadComponent: () => import('./appearance.page').then((m) => m.AppearancePage),
  },
];
