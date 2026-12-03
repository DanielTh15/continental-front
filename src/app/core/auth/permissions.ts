import type { DisplayRole, SessionView } from '../api/types';

/**
 * Permisos por persona (Administración → Usuarios). La API manda en la sesión los permisos
 * efectivos de cada persona; esto solo decide qué se muestra. La API los vuelve a revisar siempre.
 * Debe coincidir con pos-api: src/core/auth/permissions.ts.
 */
export type PermissionKey =
  | 'mesas'
  | 'reservas'
  | 'cocina'
  | 'caja'
  | 'gastos'
  | 'puntos'
  | 'informes'
  | 'carta'
  | 'salon'
  | 'inventario'
  | 'nomina'
  | 'contingencia'
  | 'ajustes';

export type PermissionMap = Record<PermissionKey, boolean>;

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'mesas',
  'reservas',
  'cocina',
  'caja',
  'gastos',
  'puntos',
  'informes',
  'carta',
  'salon',
  'inventario',
  'nomina',
  'contingencia',
  'ajustes',
];

/** Permisos de la zona de Administración (con uno basta para entrar a /admin). */
export const ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  'informes',
  'carta',
  'salon',
  'inventario',
  'nomina',
  'contingencia',
  'ajustes',
];

/** Lo que trae cada rol (si la sesión no trae permisos, p. ej. una API anterior). */
export const ROLE_DEFAULTS: Record<
  Exclude<DisplayRole, 'SUPER_ADMIN'>,
  readonly PermissionKey[]
> = {
  ADMIN: PERMISSION_KEYS,
  CAJERO: ['mesas', 'reservas', 'cocina', 'caja', 'gastos', 'puntos'],
  MESERO: ['mesas', 'reservas'],
  COCINA: ['cocina'],
};

export function defaultsFor(role: DisplayRole | null): PermissionMap {
  const on = new Set<PermissionKey>(role && role !== 'SUPER_ADMIN' ? ROLE_DEFAULTS[role] : []);
  return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, on.has(k)])) as PermissionMap;
}

/** Permisos efectivos de la sesión. El super administrador en soporte lo ve todo (solo lectura). */
export function permissionsOf(session: SessionView | null): PermissionMap {
  if (!session) return defaultsFor(null);
  const { role } = session.user;
  if (role === 'SUPER_ADMIN') return session.support ? defaultsFor('ADMIN') : defaultsFor(null);
  return session.user.permissions ?? defaultsFor(role);
}

/** Ruta de Administración → permiso que la abre. `null`: solo el administrador (Usuarios). */
export const ADMIN_ROUTE_PERMISSION: Record<string, PermissionKey | null> = {
  '': 'informes',
  carta: 'carta',
  'codigos-descuento': 'carta',
  salon: 'salon',
  'pedidos-qr': 'salon',
  'domicilios-whatsapp': 'ajustes',
  reservas: 'ajustes',
  puntos: 'ajustes',
  'medios-de-pago': 'ajustes',
  usuarios: null,
  caja: 'informes',
  'gastos-y-nomina': 'nomina',
  inventario: 'inventario',
  contingencia: 'contingencia',
  ajustes: 'ajustes',
  apariencia: 'ajustes',
};
