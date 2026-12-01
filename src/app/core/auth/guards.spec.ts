import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  type ActivatedRouteSnapshot,
  provideRouter,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import type { DisplayRole } from '../api/types';
import { AuthStore } from './auth.store';
import { accountReadyGuard, authGuard, OPEN_URL, roleGuard } from './guards';
import { fakeSession } from './testing';

const route = {} as ActivatedRouteSnapshot;
const state = (url: string) => ({ url }) as RouterStateSnapshot;
const run = (guard: ReturnType<typeof roleGuard>, url = '/x') =>
  TestBed.runInInjectionContext(() => guard(route, state(url)));
const target = (r: unknown) => (r instanceof UrlTree ? r.toString() : r);

describe('guards de rutas', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const as = (role: DisplayRole, extra: Parameters<typeof fakeSession>[1] = {}) =>
    TestBed.inject(AuthStore).session.set(fakeSession(role, extra));

  it('sin sesión lleva al login recordando a dónde iba', async () => {
    expect(target(await run(authGuard, '/admin/usuarios'))).toBe(
      '/login?vuelta=%2Fadmin%2Fusuarios',
    );
  });

  it('sin sesión, la pantalla principal abre la carta general (o el login si no hay)', async () => {
    const opened: string[] = [];
    TestBed.overrideProvider(OPEN_URL, { useValue: (u: string) => opened.push(u) });
    const http = TestBed.inject(HttpTestingController);
    const first = run(authGuard, '/') as Promise<unknown>;
    await Promise.resolve();
    http.expectOne('/api/public/principal').flush({ code: 'continental' });
    expect(await first).toBe(false);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(/\/c\/continental$/);

    const second = run(authGuard, '/') as Promise<unknown>;
    await Promise.resolve();
    http.expectOne('/api/public/principal').flush({ code: null });
    expect(target(await second)).toBe('/login');
  });

  it('cada zona solo para sus roles', () => {
    const adminZone = roleGuard(['ADMIN'], { support: true });
    as('MESERO');
    expect(target(run(adminZone))).toBe('/sin-permiso');
    as('ADMIN');
    expect(run(adminZone)).toBe(true);
    as('SUPER_ADMIN');
    expect(target(run(adminZone))).toBe('/sin-permiso');
    as('SUPER_ADMIN', { support: { tenantId: 't', tenantName: 'X', expiresAt: '' } });
    expect(run(adminZone)).toBe(true);
    // En soporte sigue pudiendo ir a su panel de plataforma.
    expect(run(roleGuard(['SUPER_ADMIN']))).toBe(true);
  });

  it('clave temporal y restaurante desactivado se atienden antes que todo', () => {
    const pending = fakeSession('CAJERO');
    pending.user.mustChangePassword = true;
    TestBed.inject(AuthStore).session.set(pending);
    expect(target(run(accountReadyGuard))).toBe('/cambiar-clave');
    as('CAJERO', { tenant: { id: 't', name: 'X', active: false } });
    expect(target(run(accountReadyGuard))).toBe('/restaurante-desactivado');
    as('CAJERO');
    expect(run(accountReadyGuard)).toBe(true);
  });
});
