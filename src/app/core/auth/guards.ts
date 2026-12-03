import { HttpClient } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { publicCartaUrl } from '../../features/admin/appearance/carta-appearance';
import type { DisplayRole } from '../api/types';
import { AuthStore } from './auth.store';
import { ADMIN_PERMISSIONS, ADMIN_ROUTE_PERMISSION, type PermissionKey } from './permissions';

/** Abre otra dirección (la carta es otra app). Se reemplaza en las pruebas. */
export const OPEN_URL = new InjectionToken<(url: string) => void>('abrir dirección', {
  factory: () => (url) => globalThis.location.assign(url),
});

/**
 * Con sesión. Sin ella: la pantalla principal (/) abre la carta general del restaurante, que tiene
 * «Iniciar sesión»; cualquier otra ruta va al login (y de vuelta a donde iba).
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  if (auth.session()) return true;
  const router = inject(Router);
  if (!state.url || state.url === '/') {
    const open = inject(OPEN_URL);
    const code = await firstValueFrom(
      inject(HttpClient).get<{ code: string | null }>('/api/public/principal'),
    ).then(
      (r) => r?.code ?? null,
      () => null,
    );
    if (code) {
      open(publicCartaUrl(code, globalThis.location));
      return false;
    }
    return router.createUrlTree(['/login']);
  }
  return router.createUrlTree(['/login'], { queryParams: { vuelta: state.url } });
};

/** Pantallas para quien NO ha iniciado sesión (login). */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  return auth.session() ? inject(Router).parseUrl(auth.home()) : true;
};

/** La raíz lleva a la pantalla de inicio de cada rol. */
export const homeRedirectGuard: CanActivateFn = () =>
  inject(Router).parseUrl(inject(AuthStore).home());

/** Clave temporal: primero cambiarla. Restaurante desactivado: explicarlo. */
export const accountReadyGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const s = auth.session();
  if (!s) return true;
  if (s.user.mustChangePassword) return inject(Router).parseUrl('/cambiar-clave');
  if (s.tenant && !s.tenant.active) return inject(Router).parseUrl('/restaurante-desactivado');
  return true;
};

/**
 * Solo ciertos roles (la API lo vuelve a comprobar en cada petición; esto solo evita pantallas
 * que no le sirven a la persona). `support`: el super administrador en modo soporte cuenta como admin.
 */
export function roleGuard(
  roles: DisplayRole[],
  options: { support?: boolean } = {},
): CanActivateFn {
  return () => {
    const auth = inject(AuthStore);
    const s = auth.session();
    if (!s) return inject(Router).parseUrl('/login');
    const role = s.user.role;
    if (role === 'SUPER_ADMIN' && s.support && options.support) return true;
    return roles.includes(role) ? true : inject(Router).parseUrl('/sin-permiso');
  };
}

/**
 * Solo quien tiene este permiso encendido (Administración → Usuarios). La API lo vuelve a revisar
 * en cada petición; esto solo evita abrir una pantalla que no le va a servir.
 */
export function permissionGuard(key: PermissionKey): CanActivateFn {
  return () => {
    const auth = inject(AuthStore);
    if (!auth.session()) return inject(Router).parseUrl('/login');
    return auth.permissions()[key] ? true : inject(Router).parseUrl('/sin-permiso');
  };
}

/** Entrar a Administración: el administrador, el soporte, o quien tenga algún permiso de ahí. */
export const adminZoneGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const s = auth.session();
  if (!s) return inject(Router).parseUrl('/login');
  if (s.user.role === 'ADMIN' || (s.user.role === 'SUPER_ADMIN' && s.support)) return true;
  if (s.user.role === 'SUPER_ADMIN') return inject(Router).parseUrl('/sin-permiso');
  const can = auth.permissions();
  return ADMIN_PERMISSIONS.some((k) => can[k]) ? true : inject(Router).parseUrl('/sin-permiso');
};

/**
 * Cada pantalla de Administración revisa su permiso (ADMIN_ROUTE_PERMISSION). «Usuarios» queda
 * solo para el administrador. En el Resumen, si no tiene «informes», lo lleva a su primera zona.
 */
export function adminSectionGuard(path: string): CanActivateFn {
  return () => {
    const auth = inject(AuthStore);
    const s = auth.session();
    if (!s) return inject(Router).parseUrl('/login');
    const isAdmin = s.user.role === 'ADMIN' || (s.user.role === 'SUPER_ADMIN' && !!s.support);
    const key = ADMIN_ROUTE_PERMISSION[path];
    const ok = key === null || key === undefined ? isAdmin : auth.permissions()[key];
    if (ok) return true;
    const home = auth.home();
    if (path === '' && home !== '/admin') return inject(Router).parseUrl(home);
    return inject(Router).parseUrl('/sin-permiso');
  };
}
