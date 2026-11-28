import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import type { DisplayRole } from '../api/types';
import { AuthStore } from './auth.store';

/** Con sesión. Sin ella, al login (y de vuelta a donde iba). */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthStore);
  if (auth.session()) return true;
  return inject(Router).createUrlTree(['/login'], {
    queryParams: state.url && state.url !== '/' ? { vuelta: state.url } : {},
  });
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
