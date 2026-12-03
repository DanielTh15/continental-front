/**
 * Tipos de las respuestas de la API (pos-api). Se mantienen a mano mientras las respuestas no
 * declaren su esquema en el OpenAPI (pendiente: ver PLAN.md §0.3); deben coincidir con pos-api.
 */

import type { PermissionKey, PermissionMap } from '../auth/permissions';

export type DisplayRole = 'SUPER_ADMIN' | 'ADMIN' | 'CAJERO' | 'MESERO' | 'COCINA';
export type StaffRole = 'CAJERO' | 'MESERO' | 'COCINA';
export type ThemeModeApi = 'light' | 'dark' | 'system';

export interface ThemeView {
  preset: string;
  defaultMode: ThemeModeApi;
  /** Color base propio (#rrggbb); null = los colores del tema. */
  customColor: string | null;
  version: number;
}

/** GET/PUT /api/theme/carta: apariencia de la carta del cliente (aparte del tema del personal). */
export interface CartaThemeView {
  fondo: 'carbon' | 'arena' | 'negra' | 'clara' | 'gris' | 'vainilla' | 'oscura';
  /** coral, dorado, tomate, naranja, verde, azul o un color propio #rrggbb. */
  color: string;
  version: number;
  /** Código de la carta pública (/c/<código>); null si el restaurante aún no tiene. */
  publicCode: string | null;
}

export interface SessionView {
  user: {
    id: string;
    username: string;
    fullName: string;
    role: DisplayRole;
    mustChangePassword: boolean;
    /** Permisos efectivos (los del rol con los cambios hechos a la persona). */
    permissions?: PermissionMap;
  };
  tenant: { id: string; name: string; active: boolean } | null;
  support: { tenantId: string; tenantName: string; expiresAt: string } | null;
  theme: ThemeView;
}

export interface SessionResponse {
  accessToken: string;
  expiresIn: number;
  session: SessionView;
}

export interface StaffMember {
  id: string;
  username: string;
  fullName: string;
  role: DisplayRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  /** Permisos efectivos. */
  permissions: PermissionMap;
  /** Los que se apartan de lo que trae su rol. */
  customized: PermissionKey[];
}

/** GET /api/staff/permissions (y /api/platform/permissions). */
export interface PermissionCatalog {
  permissions: { key: PermissionKey; group: 'dia' | 'admin'; label: string; hint: string }[];
  roleDefaults: Record<'ADMIN' | 'CAJERO' | 'MESERO' | 'COCINA', PermissionKey[]>;
}

export interface TenantSummary {
  id: string;
  name: string;
  legalName: string | null;
  nit: string | null;
  isActive: boolean;
  createdAt: string;
  activeUsers: number;
  admins: { id: string; username: string; fullName: string; mustChangePassword: boolean }[];
}

export interface CreatedAdmin {
  userId: string;
  username: string;
  temporaryPassword: string;
}

/** Cuerpo de error de la API: { code, message, details?, requestId }. */
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

export const ROLE_LABEL: Record<DisplayRole, string> = {
  SUPER_ADMIN: 'Super administrador',
  ADMIN: 'Administrador',
  CAJERO: 'Cajero',
  MESERO: 'Mesero',
  COCINA: 'Cocina',
};

// ---- Carta (GET /api/menu) ------------------------------------------------------------------

export interface MenuStation {
  id: string;
  name: string;
  sort: number;
  isActive: boolean;
}

export interface MenuVariant {
  id: string;
  name: string;
  priceCop: number;
  sort: number;
  isActive: boolean;
}

/** Una imagen guardada en dos tamaños (URLs relativas: /api/public/fotos/...). */
export interface ImageUrls {
  small: string;
  large: string;
}

export interface MenuProduct {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  /** Foto opcional; sin ella, la carta pública usa el color de la categoría. */
  photo: ImageUrls | null;
  sort: number;
  isActive: boolean;
  isSoldOut: boolean;
  /** Puesto en el carrusel de la carta pública (1 a 5), o null si no está destacado. */
  featuredRank: number | null;
  /** Promoción (experimental): 2x1, descuento o combo. Los códigos de descuento no le aplican. */
  promo?: ProductPromo | null;
  variants: MenuVariant[];
  modifierGroupIds: string[];
}

export interface MenuCategory {
  id: string;
  name: string;
  color: string;
  stationId: string | null;
  sort: number;
  isActive: boolean;
  products: MenuProduct[];
}

export interface MenuModifier {
  id: string;
  name: string;
  priceDeltaCop: number;
  sort: number;
  isActive: boolean;
}

export interface MenuGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sort: number;
  isActive: boolean;
  modifiers: MenuModifier[];
}

export interface MenuAdmin {
  version: number;
  stations: MenuStation[];
  categories: MenuCategory[];
  modifierGroups: MenuGroup[];
}

export type ReorderKind =
  'stations' | 'categories' | 'products' | 'variants' | 'modifierGroups' | 'modifiers';

// ---- Salón (GET /api/floor) ---------------------------------------------------------------------

export interface FloorTable {
  id: string;
  zoneId: string;
  label: string;
  seats: number;
  sort: number;
  isActive: boolean;
  /** Código del QR de la mesa: /c/<restaurante>?mesa=<qrToken>. */
  qrToken: string;
  /** Posición en el plano del salón (% del ancho y alto, 0–100); null = sin ubicar. */
  posX: number | null;
  posY: number | null;
}

export interface FloorZone {
  id: string;
  name: string;
  sort: number;
  isActive: boolean;
  tables: FloorTable[];
}

// ---- Medios de pago (GET /api/payment-methods) -------------------------------------------------

export interface PaymentMethod {
  id: string;
  name: string;
  isCash: boolean;
  /** Comisión en puntos básicos: 299 = 2,99 %. */
  feeBp: number;
  sort: number;
  isActive: boolean;
}

// ---- Bootstrap del mesero (GET /api/bootstrap/mesero) ------------------------------------------

export interface WaiterProduct {
  id: string;
  name: string;
  description: string | null;
  isSoldOut: boolean;
  promo?: ProductPromo | null;
  /** `priceCop` ya trae la promoción; `regularPriceCop` es el precio sin ella. */
  variants: { id: string; name: string; priceCop: number; regularPriceCop?: number | null }[];
  modifierGroupIds: string[];
}

export interface WaiterBootstrap {
  version: string;
  tenant: { name: string };
  theme: ThemeView;
  menu: {
    categories: { id: string; name: string; color: string; products: WaiterProduct[] }[];
    modifierGroups: {
      id: string;
      name: string;
      minSelect: number;
      maxSelect: number;
      modifiers: { id: string; name: string; priceDeltaCop: number }[];
    }[];
  };
  zones: {
    id: string;
    name: string;
    tables: {
      id: string;
      label: string;
      seats: number;
      /** Posición en el plano del salón (%); null = sin ubicar. */
      posX?: number | null;
      posY?: number | null;
    }[];
  }[];
  frequentProductIds: string[];
}

// ---- Pedidos (Fase 3) ---------------------------------------------------------------------------

export type OrderType = 'MESA' | 'LLEVAR' | 'DOMICILIO';
export type DeliveryStatus = 'PENDIENTE' | 'EN_CAMINO' | 'ENTREGADO';
export type OrderStatus = 'OPEN' | 'CLOSED' | 'VOIDED';
export type LineStatus = 'PENDIENTE' | 'PREPARANDO' | 'LISTO' | 'ENTREGADO' | 'ANULADO';

export interface OrderLine {
  id: string;
  batch: number;
  productName: string;
  variantName: string;
  qty: number;
  unitPriceCop: number;
  modifiersCop: number;
  lineTotalCop: number;
  notes: string | null;
  status: LineStatus;
  /** Precio por unidad; `qty` unidades de la adición en cada plato. */
  modifiers: { id: string; name: string; priceDeltaCop: number; qty: number }[];
  firedAt: string;
  voidReason: string | null;
}

export interface Order {
  id: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  tables: { id: string; label: string }[];
  waiter: { id: string; name: string };
  customerName: string | null;
  notes: string | null;
  totalCop: number;
  /** Caja: cobrar = totalCop − discountCop + deliveryFeeCop; dueCop = lo que falta. */
  discountCop: number;
  discountReason: string | null;
  deliveryFeeCop: number;
  tipCop: number;
  paidCop: number;
  dueCop: number;
  delivery: {
    phone: string;
    address: string;
    reference: string | null;
    status: DeliveryStatus;
    riderName: string | null;
    dispatchedAt: string | null;
    deliveredAt: string | null;
  } | null;
  closedAt: string | null;
  billRequestedAt: string | null;
  openedAt: string;
  lines: OrderLine[];
}

export interface OpenOrder {
  id: string;
  number: number;
  type: OrderType;
  tables: { id: string; label: string }[];
  waiter: { id: string; name: string };
  customerName: string | null;
  totalCop: number;
  dueCop: number;
  deliveryStatus: DeliveryStatus | null;
  billRequestedAt: string | null;
  openedAt: string;
  lineCount: number;
  readyCount: number;
}

/** Plato que manda el mesero: sin precios (los pone la API). */
export interface LineInput {
  variantId: string;
  qty: number;
  modifierIds: string[];
  notes?: string | null;
}

export interface KitchenTicket {
  orderId: string;
  number: number;
  type: OrderType;
  tables: string[];
  customerName: string | null;
  station: { id: string; name: string } | null;
  batch: number;
  firedAt: string;
  lines: {
    id: string;
    productName: string;
    variantName: string;
    qty: number;
    notes: string | null;
    modifiers: string[];
    /** ANULADO: se ve tachado unos minutos para que la cocina se entere. */
    status: 'PENDIENTE' | 'PREPARANDO' | 'LISTO' | 'ANULADO';
    voidReason: string | null;
    voidedAfterStart: boolean;
  }[];
}

export interface KitchenBoard {
  tickets: KitchenTicket[];
  stations: { id: string; name: string }[];
  /** Minutos para «se demora» y «atrasada», y campana (Administración → Ajustes). */
  settings: { delayedMin: number; lateMin: number; bell: boolean };
}

/** GET/PUT /api/settings: ajustes del restaurante. Pesos enteros; porcentajes en puntos básicos. */
export interface Settings {
  kdsDelayedMin: number;
  kdsLateMin: number;
  kdsBellEnabled: boolean;
  kdsRecallMin: number;
  openingFloatMinCop: number;
  openingFloatMaxCop: number;
  cashWarnDiffCop: number;
  cashApprovalDiffCop: number;
  blockCloseWithOpenOrders: boolean;
  tipEnabled: boolean;
  tipSuggestedBp: number;
  incEnabled: boolean;
  incRateBp: number;
  deliveryFeeDefaultCop: number;
  depleteOn: 'SEND_TO_KITCHEN' | 'PAYMENT';
}

// ---- Pedidos desde la carta (QR) ------------------------------------------------------------

export interface QrRequest {
  /** Número corto del pedido (el mismo que ve el cliente; se reinicia cada día). */
  ticket: number | null;
  id: string;
  table: { id: string; label: string } | null;
  /** Pedido abierto de la mesa: al aprobar, los platos se suman a ese pedido. */
  openOrderNumber: number | null;
  customerName: string | null;
  totalCop: number;
  /** Código de descuento que escribió el cliente (se descuenta al aprobar). */
  discount?: RequestDiscount | null;
  createdAt: string;
  expiresAt: string;
  lines: {
    productName: string;
    variantName: string;
    qty: number;
    modifiers: string[];
    notes: string | null;
    lineTotalCop: number;
  }[];
}

export interface QrSettings {
  enabled: boolean;
  ttlMin: number;
  maxPending: number;
}

// ---- Puntos Continental ---------------------------------------------------------------------

export interface LoyaltySettings {
  enabled: boolean;
  /** Pesos de compra que dan 1 punto. */
  copPerPoint: number;
  /** Lo que vale 1 punto al canjearlo, en pesos. */
  pointValueCop: number;
  /** Meses que duran los puntos (0: no vencen). */
  expiryMonths: number;
  minRedeemPoints: number;
}

export interface LoyaltyCard {
  customer: { id: string; name: string; phone: string; address: string | null };
  balance: number;
  valueCop: number;
  program: LoyaltySettings;
}

export interface LoyaltyMovement {
  points: number;
  amountCop: number;
  balance: number;
}

export interface LoyaltyCustomer {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  balance: number;
  createdAt: string;
}

// ---- Caja (Fase 4) ---------------------------------------------------------------------------

export type ShiftStatus = 'OPEN' | 'PENDIENTE_APROBACION' | 'CLOSED';

export interface CashShift {
  id: string;
  number: number;
  status: ShiftStatus;
  openedAt: string;
  openedBy: string;
  openingFloatCop: number;
  paymentsCount: number;
}

export interface CashMethod {
  id: string;
  name: string;
  isCash: boolean;
  feeBp: number;
}

export interface CashMovement {
  id: string;
  direction: 'IN' | 'OUT';
  amountCop: number;
  reason: string;
  source: string;
  createdBy: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  method: string;
  isCash: boolean;
  amountCop: number;
  tipCop: number;
  feeCop: number;
  tenderedCop: number | null;
  changeCop: number | null;
  reference: string | null;
  createdAt: string;
  createdBy: string;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface PayPart {
  methodId: string;
  amountCop: number;
  tipCop: number;
  tenderedCop?: number | null;
  reference?: string | null;
}

export interface CloseResult {
  status: 'PENDIENTE_APROBACION' | 'CLOSED';
  message: string;
}

export interface ShiftSummary {
  id: string;
  number: number;
  status: ShiftStatus;
  openedAt: string;
  openedBy: string;
  closedAt: string | null;
  expectedCashCop: number | null;
  countedCashCop: number | null;
  differenceCop: number | null;
}

export interface ShiftReport {
  kind: 'X' | 'Z';
  shift: {
    id: string;
    number: number;
    status: ShiftStatus;
    openedAt: string;
    openedBy: string;
    closedAt: string | null;
    closedBy: string | null;
    approvedBy: string | null;
    closeNotes: string | null;
    approvalNotes: string | null;
  };
  byMethod: {
    method: string;
    isCash: boolean;
    count: number;
    amountCop: number;
    tipCop: number;
    feeCop: number;
  }[];
  ordersClosed: number;
  salesCop: number;
  discountsCop: number;
  deliveryFeesCop: number;
  tipsCop: number;
  feesCop: number;
  incCop: number;
  voidedPayments: number;
  movementsInCop: number;
  movementsOutCop: number;
  openingFloatCop: number;
  expectedCashCop: number;
  countedCashCop: number | null;
  differenceCop: number | null;
}

export interface Delivery {
  orderId: string;
  number: number;
  status: OrderStatus;
  customerName: string | null;
  phone: string;
  address: string;
  reference: string | null;
  deliveryStatus: DeliveryStatus;
  riderName: string | null;
  totalCop: number;
  dueCop: number;
  readyCount: number;
  lineCount: number;
  openedAt: string;
  dispatchedAt: string | null;
  deliveredAt: string | null;
}

// ---- Inventario (Fase 5) ------------------------------------------------------------------------

export type IngredientUnit = 'g' | 'ml' | 'und';

export interface Ingredient {
  id: string;
  name: string;
  unit: IngredientUnit;
  minQty: number;
  /** Costo promedio por unidad base, en milésimas de peso. */
  unitCostMilli: number;
  stockQty: number;
  valueCop: number;
  low: boolean;
  isActive: boolean;
}

export interface InventoryView {
  ingredients: Ingredient[];
  soldWithoutRecipe: { variantId: string; name: string; qty: number }[];
}

export interface InventoryMove {
  id: string;
  ingredientId: string;
  ingredientName: string;
  kind: 'COMPRA' | 'VENTA' | 'REVERSA' | 'MERMA' | 'AJUSTE';
  qty: number;
  costCop: number;
  note: string | null;
  createdAt: string;
}

export interface CountVariance {
  variance: {
    ingredientId: string;
    name: string;
    unit: IngredientUnit;
    expectedQty: number;
    countedQty: number;
    diffQty: number;
    diffCop: number;
  }[];
}

export interface RecipeView {
  variantId: string;
  productName: string;
  variantName: string;
  priceCop: number;
  costCop: number;
  marginBp: number | null;
  items: {
    ingredientId: string;
    name: string;
    unit: IngredientUnit;
    qty: number;
    costCop: number;
  }[];
}

// ---- Gastos, nómina y resumen (Fase 6) ----------------------------------------------------------

export const EXPENSE_CATEGORIES = [
  'Insumos',
  'Servicios',
  'Arriendo',
  'Mantenimiento',
  'Transporte',
  'Aseo',
  'Otros',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type PaidFrom = 'CAJA' | 'OTRO';

export interface Expense {
  id: string;
  category: string;
  description: string;
  amountCop: number;
  paidFrom: PaidFrom;
  createdBy: string;
  createdAt: string;
  voidReason: string | null;
}

export interface Employee {
  id: string;
  name: string;
  position: string;
  dailyPayCop: number;
  isActive: boolean;
  debtCop: number;
  lastPaidAt: string | null;
}

export interface PayrollEntry {
  id: string;
  employeeName: string;
  kind: 'PAGO' | 'ADELANTO' | 'DESCUENTO';
  amountCop: number;
  days: number | null;
  note: string | null;
  paidFrom: PaidFrom;
  createdAt: string;
}

export interface BusinessSummary {
  from: string;
  to: string;
  salesCop: number;
  ordersCount: number;
  avgTicketCop: number;
  tipsCop: number;
  discountsCop: number;
  feesCop: number;
  byMethod: { name: string; amountCop: number }[];
  costOfSalesCop: number;
  expensesCop: number;
  expensesByCategory: { category: string; amountCop: number }[];
  payrollCop: number;
  profitCop: number;
  voids: { name: string; lines: number; amountCop: number }[];
  topProducts: { name: string; qty: number; amountCop: number }[];
  byHour: { hour: number; amountCop: number }[];
  alerts: string[];
}

// ---- Modo contingencia (solo administrador) -----------------------------------------------------

/** Un pedido escrito en papel; se cobra con un medio por el total de la carta (+ propina). */
export interface PaperSale {
  paperRef: string;
  paperAt: string;
  type: 'MESA' | 'LLEVAR';
  tableId?: string | null;
  customerName?: string | null;
  lines: { variantId: string; qty: number; modifierIds?: string[] }[];
  methodId: string;
  tipCop: number;
}
export interface PaperIncome {
  at: string;
  amountCop: number;
  reason: string;
}
export interface PaperExpense {
  at: string;
  category: ExpenseCategory;
  description: string;
  amountCop: number;
  paidFrom: PaidFrom;
}
export interface PaperInventory {
  at: string;
  kind: 'COMPRA' | 'MERMA' | 'CONTEO';
  ingredientId: string;
  qty: number;
  totalCop?: number | null;
  note?: string | null;
}
export interface ContingencyData {
  sales: PaperSale[];
  incomes: PaperIncome[];
  expenses: PaperExpense[];
  inventory: PaperInventory[];
}
export interface ContingencyDayInput {
  day: string;
  openedAt: string;
  closedAt: string;
  openingFloatCop: number;
  countedCashCop: number | null;
  notes: string | null;
  data: ContingencyData;
}
export interface ContingencySummary {
  salesCount: number;
  salesCop: number;
  tipsCop: number;
  cashSalesCop: number;
  incomesCop: number;
  expensesCop: number;
  expensesFromCashCop: number;
  inventoryMoves: number;
  openingFloatCop: number;
  expectedCashCop: number;
  countedCashCop: number;
  differenceCop: number;
}
export interface ContingencyDay extends ContingencyDayInput {
  id: string;
  number: number;
  status: 'BORRADOR' | 'CARGADA';
  loadedAt: string | null;
  summary: ContingencySummary | null;
}
export interface ContingencyDayItem {
  id: string;
  number: number;
  status: 'BORRADOR' | 'CARGADA';
  day: string;
  salesCount: number;
  incomesCount: number;
  expensesCount: number;
  inventoryCount: number;
  updatedAt: string;
  loadedAt: string | null;
}

// ---- Domicilios por link (experimental) -------------------------------------------------------

export interface DeliveryZone {
  name: string;
  feeCop: number;
}

/** GET/PUT /api/delivery/settings: domicilios por link de WhatsApp. */
export interface DeliveryLinkSettings {
  enabled: boolean;
  /** Con indicativo (573001234567); null si no está configurado. */
  whatsapp: string | null;
  feeCop: number;
  minOrderCop: number;
  zones: DeliveryZone[];
}

export type DeliveryPayment = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';

/** GET /api/qr-requests/domicilios: domicilios del link por confirmar en la caja. */
export interface DeliveryLinkRequest {
  id: string;
  ticket: number | null;
  customerName: string | null;
  delivery: {
    phone: string;
    address: string;
    zone: string | null;
    reference: string | null;
    payment: DeliveryPayment;
    cashForCop: number | null;
  };
  totalCop: number;
  deliveryFeeCop: number;
  discount?: RequestDiscount | null;
  grandTotalCop: number;
  createdAt: string;
  expiresAt: string;
  lines: QrRequest['lines'];
}

// ---- Reservas (experimental) ------------------------------------------------------------------

export type ReservationStatus =
  'PENDIENTE' | 'CONFIRMADA' | 'LLEGO' | 'CANCELADA' | 'NO_VINO' | 'LIBERADA';

/** GET /api/reservations?fecha=: reservas del día. LIBERADA = no llegó a tiempo. */
export interface Reservation {
  id: string;
  number: number;
  status: ReservationStatus;
  customerName: string;
  people: number;
  table: string;
  tableId: string;
  phone: string;
  notes: string | null;
  date: string;
  time: string;
  startsAt: string;
  endsAt: string;
  arriveBy: string;
  createdAt: string;
}

/** GET/PUT /api/reservations/settings. */
export interface ReservationSettings {
  enabled: boolean;
  minAdvanceMin: number;
  durationMin: number;
  maxDays: number;
  openTime: string;
  closeTime: string;
  /** Días con reservas: 0 (domingo) a 6 (sábado). */
  days: string;
  slotMin: number;
  maxParty: number;
  arriveBeforeMin: number;
}

// ---- Códigos de descuento y promociones (experimental) -----------------------------------------

export type PromoKind = 'DOS_X_UNO' | 'DESCUENTO' | 'COMBO';

export interface ProductPromo {
  kind: PromoKind;
  percent: number | null;
}

export interface RequestDiscount {
  code: string;
  percent: number;
  amountCop: number;
}

/** GET/POST/PUT /api/discount-codes. */
export interface DiscountCode {
  id: string;
  code: string;
  percent: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  state: 'ACTIVO' | 'AGOTADO' | 'APAGADO';
  createdAt: string;
}
