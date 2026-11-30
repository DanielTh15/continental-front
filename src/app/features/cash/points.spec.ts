import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { settle, text, type } from '../../../testing/dom';
import type { LoyaltyCard, LoyaltySettings } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { loyaltyExample, LoyaltySettingsPage } from '../admin/loyalty/loyalty-settings.page';
import { cleanCode, PointsPage, pointsFor } from './points.page';

const PROGRAM: LoyaltySettings = {
  enabled: true,
  copPerPoint: 1000,
  pointValueCop: 10,
  expiryMonths: 12,
  minRedeemPoints: 100,
};

const CARD: LoyaltyCard = {
  customer: { id: 'c1', name: 'Ana Pérez', phone: '3001234567', address: 'Calle 1 # 2-3' },
  balance: 250,
  valueCop: 2500,
  program: PROGRAM,
};

describe('Puntos Continental (caja y administración)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('CAJERO'));
  });

  it('el código se limpia y los puntos se calculan hacia abajo', () => {
    expect(cleanCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(cleanCode('ABCD0000')).toBeNull(); // sin 0 ni 1 para no confundir
    expect(pointsFor(45_900, 1000)).toBe(45);
    expect(loyaltyExample(PROGRAM)).toContain('da 50 puntos');
    expect(loyaltyExample(PROGRAM)).toContain('1 %');
  });

  it('leer el código, sumar por la compra y canjear (el canje cierra la tarjeta)', async () => {
    const fixture = TestBed.createComponent(PointsPage);
    TestBed.tick();
    http.expectOne('/api/loyalty/customers').flush({ customers: [] });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Aún no hay clientes registrados.');

    type(el, '#puntos-codigo', 'abcd 2345');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/api/loyalty/codes/ABCD2345').flush(CARD);
    await settle(fixture);
    expect(text(el)).toContain('Ana Pérez');
    expect(text(el)).toContain('250 puntos');
    expect(await a11yViolations(el)).toEqual([]);

    type(el, '#puntos-compra', '45.900');
    await fixture.whenStable();
    expect(text(el)).toContain('Suma 45 puntos');
    el.querySelectorAll('form')[1]!.dispatchEvent(new Event('submit'));
    const earn = http.expectOne('/api/loyalty/earn');
    expect(earn.request.body).toEqual({ code: 'ABCD2345', amountCop: 45900 });
    earn.flush({ points: 45, amountCop: 45900, balance: 295 });
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    http.expectOne('/api/loyalty/customers').flush({ customers: [] });
    await settle(fixture);
    expect(text(el)).toContain('295 puntos');

    type(el, '#puntos-canje', '200');
    await fixture.whenStable();
    expect(text(el)).toContain('Descuento de');
    el.querySelectorAll('form')[2]!.dispatchEvent(new Event('submit'));
    const redeem = http.expectOne('/api/loyalty/redeem');
    expect(redeem.request.body).toEqual({ code: 'ABCD2345', points: 200 });
    redeem.flush({ points: -200, amountCop: 2000, balance: 95 });
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
    http.expectOne('/api/loyalty/customers').flush({ customers: [] });
    await settle(fixture);
    expect(text(el)).not.toContain('Ana Pérez');
  });

  it('un código mal escrito no llama al servidor', async () => {
    const fixture = TestBed.createComponent(PointsPage);
    TestBed.tick();
    http.expectOne('/api/loyalty/customers').flush({ customers: [] });
    const el = fixture.nativeElement as HTMLElement;
    type(el, '#puntos-codigo', '123');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectNone((r) => r.url.startsWith('/api/loyalty/codes'));
    expect(text(el)).toContain('8 letras y números');
  });

  it('administración: reglas con un ejemplo y se guardan; accesible', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
    const fixture = TestBed.createComponent(LoyaltySettingsPage);
    TestBed.tick();
    http.expectOne('/api/loyalty/settings').flush({ ...PROGRAM, enabled: false });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Una compra de');
    expect(await a11yViolations(el)).toEqual([]);
    type(el, '#pt-valor', '20');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/loyalty/settings');
    expect(req.request.body).toEqual({ ...PROGRAM, enabled: false, pointValueCop: 20 });
    req.flush({ ...PROGRAM, pointValueCop: 20 });
    await settle(fixture);
  });
});
