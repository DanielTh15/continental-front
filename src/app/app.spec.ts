import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { AuthStore } from './core/auth/auth.store';
import { fakeSession } from './core/auth/testing';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('se crea', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('sin sesión y sin carta principal, la raíz lleva al login', async () => {
    const created = RouterTestingHarness.create('/');
    await new Promise((r) => setTimeout(r));
    TestBed.inject(HttpTestingController).expectOne('/api/public/principal').flush({ code: null });
    const harness = await created;
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Iniciar sesión',
    );
  });

  it('con sesión de mesero, la raíz lleva a Mesas dentro del shell', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('MESERO'));
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(HttpTestingController)).toBeTruthy();
    expect(harness.routeNativeElement?.textContent).toContain('Mesas');
    expect(harness.routeNativeElement?.textContent).toContain('Ana Admin · Mesero');
  });

  it('un mesero que escribe /admin a mano ve "sin permiso"', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('MESERO'));
    const harness = await RouterTestingHarness.create('/admin/usuarios');
    expect(harness.routeNativeElement?.textContent).toContain('No tienes permiso');
  });

  it('la página de estado sigue disponible sin sesión', async () => {
    const harness = await RouterTestingHarness.create('/estado');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Estado del sistema',
    );
    TestBed.inject(HttpTestingController).match(() => true);
  });
});
