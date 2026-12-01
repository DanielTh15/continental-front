import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { a11yViolations } from '../../../testing/a11y';
import { button, settle, text, type } from '../../../testing/dom';
import type { CashShift, OpenOrder, Order } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { SETTINGS } from '../admin/settings/testing';
import { quickBills, splitEqual, suggestedTip } from './cash.api';
import { CashHomePage } from './cash-home.page';
import { precuentaLines } from './receipts';

const SHIFT: CashShift = {
  id: 's1',
  number: 3,
  status: 'OPEN',
  openedAt: '2026-12-01T12:00:00Z',
  openedBy: 'Caro',
  openingFloatCop: 100_000,
  paymentsCount: 0,
};

const OPEN: OpenOrder = {
  id: 'o1',
  number: 12,
  type: 'MESA',
  tables: [{ id: 't7', label: 'Mesa 7' }],
  waiter: { id: 'u1', name: 'Ana' },
  customerName: null,
  totalCop: 17_000,
  dueCop: 17_000,
  deliveryStatus: null,
  billRequestedAt: '2026-12-01T12:30:00Z',
  openedAt: '2026-12-01T12:00:00Z',
  lineCount: 2,
  readyCount: 0,
};

const ORDER: Order = {
  id: 'o1',
  number: 12,
  type: 'MESA',
  status: 'OPEN',
  tables: [{ id: 't7', label: 'Mesa 7' }],
  waiter: { id: 'u1', name: 'Ana' },
  customerName: null,
  notes: null,
  totalCop: 17_000,
  discountCop: 0,
  discountReason: null,
  deliveryFeeCop: 0,
  tipCop: 0,
  paidCop: 0,
  dueCop: 17_000,
  delivery: null,
  closedAt: null,
  billRequestedAt: null,
  openedAt: '2026-12-01T12:00:00Z',
  lines: [
    {
      id: 'l1',
      batch: 1,
      productName: 'PERRO',
      variantName: 'Único',
      qty: 2,
      unitPriceCop: 8_500,
      modifiersCop: 0,
      lineTotalCop: 17_000,
      notes: null,
      status: 'LISTO',
      modifiers: [],
      firedAt: '2026-12-01T12:00:00Z',
      voidReason: null,
    },
  ],
};

describe('caja (Fase 4)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RealtimeService, useValue: { on: () => NEVER, live: signal(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('CAJERO'));
  });
  afterEach(() => document.getElementById('pos-print')?.remove());

  it('billetes rápidos, partes iguales que suman exacto y propina redondeada', () => {
    expect(quickBills(17_000)).toEqual([17_000, 20_000, 50_000, 100_000]);
    expect(splitEqual(37_000, 3)).toEqual([12_334, 12_333, 12_333]);
    expect(splitEqual(37_000, 3).reduce((a, b) => a + b)).toBe(37_000);
    expect(suggestedTip(17_000, 1000)).toBe(1_700);
  });

  it('la precuenta suma, separa el impoconsumo y dice que la propina es voluntaria', () => {
    const lines = precuentaLines(
      { ...ORDER, discountCop: 2_000, discountReason: 'cumpleaños' },
      'Continental',
      { enabled: true, bp: 1000 },
      { enabled: true, bp: 800 },
    );
    const flat = JSON.stringify(lines);
    expect(flat).toContain('TOTAL');
    expect(flat).toMatch(/15\.000/);
    expect(flat).toContain('Incluye impoconsumo 8 %');
    expect(flat).toContain('La propina es voluntaria.');
  });

  it('sin turno pide la base; abre y lista lo que pidió la cuenta primero', async () => {
    const fixture = TestBed.createComponent(CashHomePage);
    http.expectOne('/api/cash/shift').flush({ shift: null });
    http.expectOne('/api/orders/open').flush({ orders: [] });
    http.expectOne('/api/cash/movements').flush({ movements: [] });
    await settle(fixture);
    http.expectOne('/api/cash/methods').flush({ methods: [] });
    http.expectOne('/api/settings').flush(SETTINGS);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Base de la caja');
    expect(await a11yViolations(el)).toEqual([]);
    type(el, '#base', '150000');
    button(el, 'Abrir caja').click();
    const req = http.expectOne('/api/cash/shift/open');
    expect(req.request.body).toEqual({ openingFloatCop: 150_000 });
    req.flush({ shift: SHIFT });
    await settle(fixture);
    expect(text(el)).toContain('Turno #3');
    fixture.destroy();
  }, 20_000);

  it('cobra en efectivo con devuelta y la clave de idempotencia', async () => {
    const fixture = TestBed.createComponent(CashHomePage);
    http.expectOne('/api/cash/shift').flush({ shift: SHIFT });
    http.expectOne('/api/orders/open').flush({ orders: [OPEN] });
    http.expectOne('/api/cash/movements').flush({ movements: [] });
    await settle(fixture);
    http.expectOne('/api/cash/methods').flush({
      methods: [
        { id: 'm-cash', name: 'Efectivo', isCash: true, feeBp: 0 },
        { id: 'm-card', name: 'Datáfono', isCash: false, feeBp: 300 },
      ],
    });
    http.expectOne('/api/settings').flush({ ...SETTINGS, tipEnabled: true });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Pidió la cuenta');
    (el.querySelector('ul button') as HTMLButtonElement).click();
    await settle(fixture);
    http.expectOne('/api/orders/o1').flush(ORDER);
    http.expectOne('/api/cash/orders/o1/payments').flush({ payments: [] });
    await settle(fixture);
    const dlg = document.body;
    expect(text(dlg)).toContain('Cobrar · Mesa 7');
    button(dlg, '$ 20.000').click();
    await settle(fixture);
    expect(text(dlg)).toContain('Devuelta: $ 3.000');
    button(dlg, 'Cobrar $ 17.000').click();
    const req = http.expectOne('/api/cash/orders/o1/pay');
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.request.body).toEqual({
      payments: [
        { methodId: 'm-cash', amountCop: 17_000, tipCop: 0, tenderedCop: 20_000, reference: null },
      ],
    });
    req.flush({ changeCop: 3_000, order: { ...ORDER, status: 'CLOSED', dueCop: 0 } });
    await settle(fixture);
    fixture.destroy();
  }, 20_000);
});
