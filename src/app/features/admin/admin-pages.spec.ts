import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import type { PermissionCatalog, StaffMember } from '../../core/api/types';
import { defaultsFor } from '../../core/auth/permissions';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { navFor } from '../../shell/app-shell';
import { AppearancePage } from './appearance.page';
import { StaffPage } from './staff/staff.page';

const member = (over: Partial<StaffMember>): StaffMember => ({
  id: 'm1',
  username: 'maria',
  fullName: 'María Mesera',
  role: 'MESERO',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: null,
  createdAt: '2026-11-27T10:00:00Z',
  permissions: defaultsFor(over.role ?? 'MESERO'),
  customized: [],
  ...over,
});

export const CATALOG: PermissionCatalog = {
  permissions: [
    { key: 'mesas', group: 'dia', label: 'Mesas y pedidos', hint: 'Tomar pedidos.' },
    { key: 'reservas', group: 'dia', label: 'Reservas', hint: 'Reservas.' },
    { key: 'cocina', group: 'dia', label: 'Cocina', hint: 'Cocina.' },
    { key: 'caja', group: 'dia', label: 'Caja y cobros', hint: 'Cobrar.' },
    { key: 'inventario', group: 'admin', label: 'Inventario', hint: 'Insumos.' },
  ],
  roleDefaults: {
    ADMIN: ['mesas', 'reservas', 'cocina', 'caja', 'inventario'],
    CAJERO: ['mesas', 'reservas', 'cocina', 'caja'],
    MESERO: ['mesas', 'reservas'],
    COCINA: ['cocina'],
  },
};

describe('administración', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function renderStaff(session = fakeSession('ADMIN')) {
    TestBed.inject(AuthStore).session.set(session);
    const fixture = TestBed.createComponent(StaffPage);
    TestBed.tick();
    http.expectOne('/api/staff').flush([
      member({ id: 'u1', username: 'ana', fullName: 'Ana Admin', role: 'ADMIN' }),
      member({}),
      member({
        id: 'm2',
        username: 'carlos',
        fullName: 'Carlos Cajero',
        role: 'CAJERO',
        mustChangePassword: true,
      }),
      member({
        id: 'm3',
        username: 'pedro',
        fullName: 'Pedro Cocina',
        role: 'COCINA',
        isActive: false,
      }),
    ]);
    if (!session.support) http.expectOne('/api/staff/permissions').flush(CATALOG);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('usuarios: muestra lo que puede cada uno y abre sus permisos con interruptores', async () => {
    const el = await renderStaff();
    const text = el.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Puede: Mesas y pedidos, Reservas');
    const btn = el.querySelector<HTMLButtonElement>('[aria-label="Permisos de María Mesera"]')!;
    expect(btn).not.toBeNull();
    expect(el.querySelector('[aria-label="Permisos de Ana Admin"]')).toBeNull();
    btn.click();
    await new Promise((r) => setTimeout(r));
    const dialog = document.querySelector<HTMLElement>('app-permissions-dialog')!;
    const switches = [...dialog.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
    expect(switches.length).toBe(5);
    const caja = switches.find((b) => b.textContent?.includes('Caja y cobros'))!;
    expect(caja.getAttribute('aria-checked')).toBe('false');
    caja.click();
    TestBed.tick();
    expect(caja.getAttribute('aria-checked')).toBe('true');
    expect(caja.textContent).toContain('cambiado');
    expect(await a11yViolations(dialog)).toEqual([]);
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Guardar permisos'))!
      .click();
    const req = http.expectOne('/api/staff/m1/permissions');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.permissions).toMatchObject({ caja: true, mesas: true });
    req.flush(
      member({ permissions: { ...defaultsFor('MESERO'), caja: true }, customized: ['caja'] }),
    );
    await new Promise((r) => setTimeout(r));
    http.match('/api/staff').forEach((r) => r.flush([]));
  });

  it('la navegación sigue los permisos de cada persona', () => {
    const labels = (
      role: Parameters<typeof navFor>[0],
      perms: Partial<ReturnType<typeof defaultsFor>>,
    ) => navFor(role, false, { ...defaultsFor(role), ...perms }).map((i) => i.label);
    // Mesero con inventario: ve Inventario después de lo suyo.
    expect(labels('MESERO', { inventario: true })).toEqual(['Mesas', 'Reservas', 'Inventario']);
    // Cajero sin caja ni mesas.
    expect(labels('CAJERO', { caja: false, mesas: false })).not.toContain('Caja');
    expect(labels('CAJERO', { caja: false, mesas: false })).not.toContain('Mesas');
    // Administrador sin inventario: no lo ve, pero «Usuarios» siempre.
    const admin = labels('ADMIN', { inventario: false });
    expect(admin).not.toContain('Inventario');
    expect(admin).toContain('Usuarios');
    // Un cajero nunca ve «Usuarios».
    expect(labels('CAJERO', { inventario: true, ajustes: true })).not.toContain('Usuarios');
  });

  it('usuarios: estados con icono y texto; no se gestiona a sí mismo ni a otros administradores; accesible', async () => {
    const el = await renderStaff();
    const text = el.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Clave temporal');
    expect(text).toContain('Desactivado');
    expect(text).toContain('(tú)');
    expect(el.querySelector('[aria-label="Editar a Ana Admin"]')).toBeNull();
    expect(el.querySelector('[aria-label="Editar a María Mesera"]')).not.toBeNull();
    expect(
      [...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Reactivar')),
    ).toBe(true);
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('usuarios en modo soporte: solo lectura (sin botones de cambio)', async () => {
    const el = await renderStaff(
      fakeSession('SUPER_ADMIN', {
        support: {
          tenantId: 't1',
          tenantName: 'FAST FOOD DEMO',
          expiresAt: new Date(Date.now() + 3e6).toISOString(),
        },
      }),
    );
    expect(el.textContent).toContain('Modo soporte: puedes ver, pero no cambiar nada.');
    expect(el.querySelector('[aria-label^="Editar a"]')).toBeNull();
    expect(
      [...el.querySelectorAll('button')].some((b) =>
        /\+ Persona|Desactivar|Nueva clave/.test(b.textContent ?? ''),
      ),
    ).toBe(false);
  });

  it('apariencia: los 8 temas con vista previa; guardar se habilita solo con cambios; accesible', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
    const fixture = TestBed.createComponent(AppearancePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('input[name="tema"]').length).toBe(8);
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Guardar'),
    )!;
    expect(save.disabled).toBe(true);
    const bosque = el.querySelector<HTMLInputElement>('input[name="tema"][value="bosque"]')!;
    bosque.click();
    await fixture.whenStable();
    expect(save.disabled).toBe(false);
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('apariencia: un color propio que no se lee se corrige, se ve en la vista previa y se guarda', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
    const fixture = TestBed.createComponent(AppearancePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const hex = el.querySelector<HTMLInputElement>('#color-hex')!;
    hex.value = 'zz';
    hex.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.textContent).toContain('Escribe el color en código');
    hex.value = '#FFE066';
    hex.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.textContent).toMatch(/lo\s+ajustamos|Se lee bien/);
    expect(el.textContent).toContain('Enviar a cocina');
    expect(el.textContent).toContain('Restaurar colores del tema');
    expect(await a11yViolations(el)).toEqual([]);
    const save = [...el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Guardar'),
    )!;
    save.click();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/theme');
    expect(req.request.body).toMatchObject({ customColor: '#ffe066' });
  });

  it('«Cocina» se abre en otra pestaña; lo demás, en la misma', () => {
    for (const role of ['ADMIN', 'CAJERO'] as const) {
      const nav = navFor(role, false);
      expect(nav.find((i) => i.label === 'Cocina')?.newTab).toBe(true);
      expect(nav.filter((i) => i.newTab).map((i) => i.label)).toEqual(['Cocina']);
    }
  });

  it('la navegación muestra solo lo de cada rol', () => {
    const labels = (r: Parameters<typeof navFor>[0], s = false) => navFor(r, s).map((i) => i.label);
    expect(labels('SUPER_ADMIN')).toEqual(['Restaurantes']);
    expect(labels('SUPER_ADMIN', true)).toEqual([
      'Resumen',
      'Carta',
      'Salón',
      'Pedidos por QR',
      'Domicilios por WhatsApp',
      'Ajustes de reservas',
      'Códigos de descuento',
      'Puntos Continental',
      'Medios de pago',
      'Usuarios',
      'Turnos de caja',
      'Inventario',
      'Gastos y nómina',
      'Modo contingencia',
      'Ajustes',
      'Apariencia',
    ]);
    expect(labels('ADMIN')).toEqual([
      'Resumen',
      'Carta',
      'Salón',
      'Pedidos por QR',
      'Domicilios por WhatsApp',
      'Ajustes de reservas',
      'Códigos de descuento',
      'Puntos Continental',
      'Medios de pago',
      'Usuarios',
      'Turnos de caja',
      'Inventario',
      'Gastos y nómina',
      'Modo contingencia',
      'Ajustes',
      'Apariencia',
      'Caja',
      'Domicilios',
      'Puntos',
      'Mesas',
      'Reservas',
      'Cocina',
    ]);
    expect(labels('CAJERO')).toEqual([
      'Caja',
      'Gastos',
      'Domicilios',
      'Puntos',
      'Mesas',
      'Reservas',
      'Cocina',
    ]);
    expect(labels('MESERO')).toEqual(['Mesas', 'Reservas']);
    expect(labels('COCINA')).toEqual([]);
  });
});
