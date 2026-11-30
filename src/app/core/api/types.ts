/**
 * Tipos de las respuestas de la API (pos-api). Se mantienen a mano mientras las respuestas no
 * declaren su esquema en el OpenAPI (pendiente: ver PLAN.md §0.3); deben coincidir con pos-api.
 */

export type DisplayRole = 'SUPER_ADMIN' | 'ADMIN' | 'CAJERO' | 'MESERO' | 'COCINA';
export type StaffRole = 'CAJERO' | 'MESERO' | 'COCINA';
export type ThemeModeApi = 'light' | 'dark' | 'system';

export interface ThemeView {
  preset: string;
  defaultMode: ThemeModeApi;
  version: number;
}

/** GET/PUT /api/theme/carta: apariencia de la carta del cliente (aparte del tema del personal). */
export interface CartaThemeView {
  fondo: 'negra' | 'clara' | 'gris' | 'vainilla' | 'oscura';
  /** dorado, tomate, naranja, verde, azul o un color propio #rrggbb. */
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
  variants: { id: string; name: string; priceCop: number }[];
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
  zones: { id: string; name: string; tables: { id: string; label: string; seats: number }[] }[];
  frequentProductIds: string[];
}
