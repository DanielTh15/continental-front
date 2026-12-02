import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { button, settle, text } from '../../../testing/dom';
import type { OpenOrder, Order, WaiterBootstrap } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { OrderDetailPage } from './order-detail.page';
import { modifiersLabel, OrderDraft, unitPrice } from './orders.service';
import { TablesHomePage } from './tables-home.page';
import { BOOT } from './testing';

const VARIANT = { id: 'v1', name: 'Único', priceCop: 3700 };
const QUESO = { id: 'm1', name: 'Queso', priceDeltaCop: 2000, qty: 1 };
const PRODUCT = BOOT.menu.categories[0]!.products[0]!;

const OPEN: OpenOrder = {
  id: 'o1',
  number: 12,
  type: 'MESA',
  tables: [{ id: 't7', label: 'Mesa 7' }],
  waiter: { id: 'u1', name: 'Ana' },
  customerName: null,
  totalCop: 11400,
  dueCop: 11400,
  deliveryStatus: null,
  billRequestedAt: null,
  openedAt: '2026-11-30T12:00:00Z',
  lineCount: 2,
  readyCount: 1,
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
  totalCop: 15100,
  discountCop: 0,
  discountReason: null,
  deliveryFeeCop: 0,
  tipCop: 0,
  paidCop: 0,
  dueCop: 15100,
  delivery: null,
  closedAt: null,
  billRequestedAt: null,
  openedAt: '2026-11-30T12:00:00Z',
  lines: [
    {
      id: 'l1',
      batch: 1,
      productName: 'SENCILLO',
      variantName: 'Único',
      qty: 2,
      unitPriceCop: 3700,
      modifiersCop: 2000,
      lineTotalCop: 11400,
      notes: 'sin cebolla',
      status: 'LISTO',
      modifiers: [QUESO],
      firedAt: '2026-11-30T12:00:00Z',
      voidReason: null,
    },
    {
      id: 'l2',
      batch: 2,
      productName: 'SENCILLO',
      variantName: 'Único',
      qty: 1,
      unitPriceCop: 3700,
      modifiersCop: 0,
      lineTotalCop: 3700,
      notes: null,
      status: 'PENDIENTE',
      modifiers: [],
      firedAt: '2026-11-30T12:10:00Z',
      voidReason: null,
    },
  ],
};

describe('pedidos del mesero (Fase 3)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('MESERO'));
  });

  describe('borrador', () => {
    it('suma platos iguales, cuenta y totaliza con adiciones', () => {
      const d = TestBed.inject(OrderDraft);
      d.start({ kind: 'mesa', tableId: 't7', label: 'Mesa 7' });
      const line = { product: PRODUCT, variant: VARIANT, modifiers: [QUESO], qty: 1, notes: '' };
      d.add(line);
      d.add({ ...line, qty: 2 });
      d.add({ ...line, modifiers: [] });
      expect(d.lines()).toHaveLength(2);
      expect(d.count()).toBe(4);
      expect(d.total()).toBe(3 * 5700 + 3700);
      expect(unitPrice(line)).toBe(5700);
      expect(d.toInput()[0]).toEqual({ variantId: 'v1', qty: 3, modifierIds: ['m1'], notes: null });
    });

    it('adiciones con cantidad: cobra por unidad y repite el id al enviar', () => {
      const d = TestBed.inject(OrderDraft);
      d.start({ kind: 'llevar' });
      const doble = { ...QUESO, qty: 2 };
      d.add({ product: PRODUCT, variant: VARIANT, modifiers: [doble], qty: 2, notes: '' });
      d.add({ product: PRODUCT, variant: VARIANT, modifiers: [QUESO], qty: 1, notes: '' });
      expect(d.lines()).toHaveLength(2);
      expect(d.total()).toBe(2 * (3700 + 4000) + 5700);
      expect(d.toInput()[0]!.modifierIds).toEqual(['m1', 'm1']);
      expect(modifiersLabel([doble, { name: 'Tocineta', qty: 1 }])).toBe('2× Queso, Tocineta');
    });

    it('cambiar a otra mesa descarta lo armado; la misma mesa lo conserva', () => {
      const d = TestBed.inject(OrderDraft);
      d.start({ kind: 'mesa', tableId: 't7', label: '' });
      d.add({ product: PRODUCT, variant: VARIANT, modifiers: [], qty: 1, notes: '' });
      d.start({ kind: 'mesa', tableId: 't7', label: '' });
      expect(d.count()).toBe(1);
      d.start({ kind: 'mesa', tableId: 't1', label: '' });
      expect(d.count()).toBe(0);
    });

    it('cambiar lo armado invalida la clave de envío (es otro pedido)', () => {
      const d = TestBed.inject(OrderDraft);
      d.start({ kind: 'llevar' });
      d.add({ product: PRODUCT, variant: VARIANT, modifiers: [], qty: 1, notes: '' });
      d.sendKey.set('k1');
      d.setQty(d.lines()[0]!.key, 2);
      expect(d.sendKey()).toBeNull();
    });
  });

  it('mesas: la ocupada muestra total y platos listos, y lleva a su pedido', async () => {
    const fixture = TestBed.createComponent(TablesHomePage);
    TestBed.tick();
    http.expectOne('/api/bootstrap/mesero').flush(BOOT as WaiterBootstrap);
    http.expectOne('/api/orders/open').flush({ orders: [OPEN] });
    http.expectOne('/api/qr-requests').flush({ requests: [] });
    reservations(http).flush({
      reservations: [
        {
          id: 'r1',
          number: 1,
          status: 'CONFIRMADA',
          customerName: 'Ana',
          people: 4,
          table: 'Mesa 9',
          tableId: 't9',
          phone: '3001234567',
          notes: null,
          date: '2026-12-02',
          time: '19:30',
          startsAt: '2026-12-03T00:30:00Z',
          endsAt: '2026-12-03T02:30:00Z',
          arriveBy: '2026-12-03T00:15:00Z',
          createdAt: '2026-12-02T15:00:00Z',
        },
      ],
    });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(
      el.querySelector('[aria-label="Mesa 9, reservada a las 7:30 p. m. para Ana"]'),
    ).not.toBeNull();
    expect(text(el)).toContain('1 reserva hoy · la próxima a las 7:30 p. m.');
    const busy = el.querySelector<HTMLAnchorElement>(
      '[aria-label="Mesa 7, ocupada, $ 11.400, 1 para llevar a la mesa"]',
    );
    expect(busy).not.toBeNull();
    expect(busy!.getAttribute('href')).toBe('/mesas/pedido/o1');
    expect(el.querySelector('[aria-label="Mesa 1, libre, 2 puestos"]')).not.toBeNull();
    expect(await a11yViolations(el)).toEqual([]);
    fixture.destroy();
  });

  it('pedidos de la carta (QR): se ven arriba, se aprueban y llevan al pedido', async () => {
    const fixture = TestBed.createComponent(TablesHomePage);
    TestBed.tick();
    http.expectOne('/api/bootstrap/mesero').flush(BOOT as WaiterBootstrap);
    http.expectOne('/api/orders/open').flush({ orders: [] });
    http.expectOne('/api/qr-requests').flush({
      requests: [
        {
          id: 'q1',
          ticket: 12,
          table: { id: 't1', label: 'Mesa 1' },
          openOrderNumber: null,
          customerName: null,
          totalCop: 7400,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          lines: [
            {
              productName: 'SENCILLO',
              variantName: 'Único',
              qty: 2,
              modifiers: ['2× Queso'],
              notes: 'sin cebolla',
              lineTotalCop: 7400,
            },
          ],
        },
      ],
    });
    reservations(http).flush({ reservations: [] });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t).toContain('1 pedido de la carta por aprobar');
    expect(t).toContain('N.º 12 · Mesa 1');
    expect(t).toContain('2× SENCILLO + 2× Queso');
    expect(t).not.toContain('· Único');
    expect(await a11yViolations(el)).toEqual([]);

    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    button(el, 'Aprobar y enviar a cocina (Mesa 1)').click();
    const req = http.expectOne('/api/qr-requests/q1/approve');
    expect(req.request.method).toBe('POST');
    req.flush(ORDER);
    await settle(fixture);
    http.expectOne('/api/orders/open').flush({ orders: [] });
    http.expectOne('/api/qr-requests').flush({ requests: [] });
    reservations(http).flush({ reservations: [] });
    await settle(fixture);
    expect(text(el)).not.toContain('por aprobar');
    expect(nav).toHaveBeenCalledWith(['/mesas/pedido', 'o1']);
    fixture.destroy();
  });

  it('pedido: envíos del más nuevo al primero, «Salió» en lo listo y pedir la cuenta', async () => {
    const fixture = TestBed.createComponent(OrderDetailPage);
    fixture.componentRef.setInput('id', 'o1');
    TestBed.tick();
    await Promise.resolve();
    http.expectOne('/api/orders/o1').flush(ORDER);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t.indexOf('Envío 2')).toBeLessThan(t.indexOf('Envío 1'));
    expect(t).toContain('Listo para llevar');
    expect(t).toContain('Nota: sin cebolla');
    expect(t).toContain('Total $ 15.100');
    expect(await a11yViolations(el)).toEqual([]);

    button(el, 'Salió').click();
    const deliver = http.expectOne('/api/orders/o1/lines/l1/deliver');
    expect(deliver.request.method).toBe('POST');
    deliver.flush({
      ...ORDER,
      lines: [{ ...ORDER.lines[0]!, status: 'ENTREGADO' }, ORDER.lines[1]!],
    });
    await settle(fixture);
    expect(text(el)).toContain('Entregado');

    button(el, 'Pedir la cuenta').click();
    http
      .expectOne('/api/orders/o1/request-bill')
      .flush({ ...ORDER, billRequestedAt: '2026-11-30T12:30:00Z' });
    await settle(fixture);
    expect(text(el)).toContain('Cuenta pedida');
    fixture.destroy();
  });
});

/** La pantalla de mesas también pide las reservas de hoy. */
function reservations(http: HttpTestingController) {
  return http.expectOne((r) => r.url === '/api/reservations');
}
