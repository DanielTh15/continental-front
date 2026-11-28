/**
 * Tipos de las respuestas de la API (pos-api). Se mantienen a mano mientras las respuestas no
 * declaren su esquema en el OpenAPI; desde la Fase 2 se generan con openapi-typescript.
 */

export type DisplayRole = 'SUPER_ADMIN' | 'ADMIN' | 'CAJERO' | 'MESERO' | 'COCINA';
export type StaffRole = 'CAJERO' | 'MESERO' | 'COCINA';
export type ThemeModeApi = 'light' | 'dark' | 'system';

export interface ThemeView {
  preset: string;
  defaultMode: ThemeModeApi;
  version: number;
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
