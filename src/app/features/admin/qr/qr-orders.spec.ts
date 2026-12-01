import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, settle, text } from '../../../../testing/dom';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { qrPath } from './qr-code';
import { cartaQrUrl, QrOrdersPage } from './qr-orders.page';

describe('administración: pedidos por QR', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
  });

  it('el QR único lleva a la carta del restaurante (sin código de mesa)', () => {
    const prod = {
      protocol: 'https:',
      hostname: 'pos.ejemplo.co',
      port: '',
      origin: 'https://pos.ejemplo.co',
    };
    expect(cartaQrUrl('continental', prod)).toBe('https://pos.ejemplo.co/c/continental');
    const dev = {
      protocol: 'http:',
      hostname: 'localhost',
      port: '4200',
      origin: 'http://localhost:4200',
    };
    expect(cartaQrUrl('continental', dev)).toBe('http://localhost:4201/c/continental');
  });

  it('el QR tiene su margen blanco y dibuja celdas', () => {
    const { size, d } = qrPath('https://pos.ejemplo.co/c/continental?mesa=abc123def456');
    expect(size).toBeGreaterThanOrEqual(21 + 8);
    expect(d.length).toBeGreaterThan(100);
  });

  it('enciende los pedidos, valida en la API y muestra un solo QR para todas las mesas', async () => {
    const fixture = TestBed.createComponent(QrOrdersPage);
    TestBed.tick();
    http.expectOne('/api/qr/settings').flush({ enabled: false, ttlMin: 20, maxPending: 15 });
    http.expectOne('/api/theme/carta').flush({
      fondo: 'negra',
      color: 'dorado',
      version: 1,
      publicCode: 'continental',
    });
    http.expectOne('/api/floor').flush({
      zones: [
        {
          id: 'z1',
          name: 'Salón',
          sort: 0,
          isActive: true,
          tables: [
            {
              id: 't7',
              zoneId: 'z1',
              label: 'Mesa 7',
              seats: 4,
              sort: 0,
              isActive: true,
              qrToken: 'abc123def456',
              posX: null,
              posY: null,
            },
          ],
        },
      ],
    });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('app-qr-code')).toHaveLength(1);
    expect(el.querySelector('[aria-label="Código QR de la carta"]')).not.toBeNull();
    expect(text(el)).toContain('/c/continental');
    expect(text(el)).not.toContain('?mesa=');
    expect(await a11yViolations(el)).toEqual([]);

    el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await settle(fixture);
    button(el, 'Guardar').click();
    const req = http.expectOne('/api/qr/settings');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ enabled: true, ttlMin: 20, maxPending: 15 });
    req.flush({ enabled: true, ttlMin: 20, maxPending: 15 });
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked).toBe(true);

    // QR de una mesa: cambiar su código muestra el nuevo.
    const sel = el.querySelector<HTMLSelectElement>('#qr-mesa-sel')!;
    sel.value = 't7';
    sel.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(text(el)).toContain('?mesa=abc123def456');
    globalThis.confirm = () => true;
    button(el, 'Cambiar su código').click();
    http.expectOne('/api/floor/tables/t7/rotate-qr').flush({ qrToken: 'fff000fff000' });
    await settle(fixture);
    expect(text(el)).toContain('?mesa=fff000fff000');
    expect(await a11yViolations(el)).toEqual([]);
  }, 20_000);
});
