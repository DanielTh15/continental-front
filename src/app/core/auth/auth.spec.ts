import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthStore, homeFor } from './auth.store';
import { defaultsFor, PERMISSION_KEYS } from './permissions';
import { fakeSession, fakeSessionResponse } from './testing';

describe('sesión en la web', () => {
  let http: HttpTestingController;
  let auth: AuthStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStore);
  });

  afterEach(() => http.verify());

  async function loginAs(
    role: Parameters<typeof fakeSessionResponse>[0] = 'ADMIN',
    token = 'tok-1',
  ) {
    const p = auth.login('ana', 'clave');
    http.expectOne('/api/auth/login').flush(fakeSessionResponse(role, {}, token));
    await p;
  }

  it('al iniciar sesión guarda el perfil y el token solo en memoria (nunca en localStorage)', async () => {
    await loginAs('CAJERO');
    expect(auth.role()).toBe('CAJERO');
    expect(auth.token()).toBe('tok-1');
    expect(JSON.stringify(localStorage)).not.toContain('tok-1');
  });

  it('envía la cookie del refresh al iniciar sesión y al renovar', async () => {
    const p = auth.login('ana', 'clave');
    const req = http.expectOne('/api/auth/login');
    expect(req.request.withCredentials).toBe(true);
    req.flush(fakeSessionResponse());
    await p;
    const r = auth.refresh();
    const refresh = http.expectOne('/api/auth/refresh');
    expect(refresh.request.withCredentials).toBe(true);
    refresh.flush(fakeSessionResponse());
    await r;
  });

  it('renueva una sola vez aunque varias partes lo pidan al mismo tiempo', async () => {
    const a = auth.refresh();
    const b = auth.refresh();
    http.expectOne('/api/auth/refresh').flush(fakeSessionResponse('MESERO', {}, 'tok-2'));
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(auth.token()).toBe('tok-2');
  });

  it('visita nueva (204, sin cookie): queda sin sesión y sin errores', async () => {
    const r = auth.refresh();
    http.expectOne('/api/auth/refresh').flush(null, { status: 204, statusText: 'No Content' });
    expect(await r).toBe(false);
    expect(auth.session()).toBeNull();
  });

  it('si la sesión venció (401), queda sin sesión (sin errores)', async () => {
    const r = auth.refresh();
    http
      .expectOne('/api/auth/refresh')
      .flush({ code: 'SESION_VENCIDA', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    expect(await r).toBe(false);
    expect(auth.session()).toBeNull();
  });

  it('el interceptor pone el token en /api y no en otros sitios', async () => {
    await loginAs();
    const client = TestBed.inject(HttpClient);
    void firstValueFrom(client.get('/api/staff'));
    expect(http.expectOne('/api/staff').request.headers.get('Authorization')).toBe('Bearer tok-1');
    void firstValueFrom(client.get('https://otro-sitio.com/x'));
    expect(http.expectOne('https://otro-sitio.com/x').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('ante un 401 renueva la sesión y repite la petición con el token nuevo', async () => {
    await loginAs('ADMIN', 'viejo');
    const client = TestBed.inject(HttpClient);
    const result = firstValueFrom(client.get<string[]>('/api/staff'));
    http
      .expectOne('/api/staff')
      .flush({ code: 'NO_AUTENTICADO', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/refresh').flush(fakeSessionResponse('ADMIN', {}, 'nuevo'));
    await Promise.resolve();
    await new Promise((r) => setTimeout(r));
    const retry = http.expectOne('/api/staff');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer nuevo');
    retry.flush(['ok']);
    expect(await result).toEqual(['ok']);
  });

  it('si la renovación falla, lleva al login', async () => {
    await loginAs();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const client = TestBed.inject(HttpClient);
    const result = firstValueFrom(client.get('/api/staff')).catch((e: unknown) => e);
    http.expectOne('/api/staff').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    await result;
    expect(auth.session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('un 403 (sin permiso) no intenta renovar', async () => {
    await loginAs('MESERO');
    const client = TestBed.inject(HttpClient);
    const result = firstValueFrom(client.get('/api/staff')).catch((e: unknown) => e);
    http
      .expectOne('/api/staff')
      .flush({ code: 'SIN_PERMISO', message: 'x' }, { status: 403, statusText: 'Forbidden' });
    await result;
    http.expectNone('/api/auth/refresh');
  });

  it('cada rol tiene su pantalla de inicio', () => {
    expect(homeFor(null)).toBe('/login');
    expect(homeFor(fakeSession('SUPER_ADMIN'))).toBe('/super');
    expect(
      homeFor(
        fakeSession('SUPER_ADMIN', { support: { tenantId: 't1', tenantName: 'X', expiresAt: '' } }),
      ),
    ).toBe('/admin');
    expect(homeFor(fakeSession('ADMIN'))).toBe('/admin');
    expect(homeFor(fakeSession('CAJERO'))).toBe('/caja');
    expect(homeFor(fakeSession('MESERO'))).toBe('/mesas');
    expect(homeFor(fakeSession('COCINA'))).toBe('/cocina');
    // Con permisos cambiados: la primera zona que tenga encendida.
    const withPerms = (role: 'CAJERO' | 'ADMIN', perms: Record<string, boolean>) => {
      const s = fakeSession(role);
      return { ...s, user: { ...s.user, permissions: { ...defaultsFor(role), ...perms } } };
    };
    expect(homeFor(withPerms('CAJERO', { caja: false }))).toBe('/mesas');
    expect(homeFor(withPerms('ADMIN', { informes: false }))).toBe('/admin/carta');
    const nothing = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, false]));
    expect(homeFor(withPerms('CAJERO', nothing))).toBe('/sin-permiso');
    expect(homeFor(withPerms('ADMIN', nothing))).toBe('/admin/usuarios');
    const pending = fakeSession('MESERO');
    pending.user.mustChangePassword = true;
    expect(homeFor(pending)).toBe('/cambiar-clave');
    expect(homeFor(fakeSession('CAJERO', { tenant: { id: 't', name: 'X', active: false } }))).toBe(
      '/restaurante-desactivado',
    );
  });
});
