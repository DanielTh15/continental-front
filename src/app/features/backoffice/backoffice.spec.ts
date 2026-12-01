import { DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { button, settle, text, type } from '../../../testing/dom';
import type { BusinessSummary, Employee } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { AdminHomePage, summaryCsv } from '../admin/admin-home.page';
import { PaperDialog } from '../cash/paper.dialog';
import { contingencyLines } from '../cash/receipts';
import { BOOT } from '../waiter/testing';
import { ExpensesPanel } from './expenses.panel';
import { netPay, PayrollPanel } from './payroll.panel';

const tick = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }
};

const SUMMARY: BusinessSummary = {
  from: '2026-12-01',
  to: '2026-12-01',
  salesCop: 500_000,
  ordersCount: 20,
  avgTicketCop: 25_000,
  tipsCop: 12_000,
  discountsCop: 5_000,
  feesCop: 3_000,
  byMethod: [
    { name: 'Efectivo', amountCop: 300_000 },
    { name: 'Nequi', amountCop: 200_000 },
  ],
  costOfSalesCop: 180_000,
  expensesCop: 40_000,
  expensesByCategory: [{ category: 'Insumos', amountCop: 40_000 }],
  payrollCop: 120_000,
  profitCop: 157_000,
  voids: [{ name: 'Ana', lines: 2, amountCop: 17_000 }],
  topProducts: [{ name: 'PERRO', qty: 30, amountCop: 111_000 }],
  byHour: [
    { hour: 12, amountCop: 200_000 },
    { hour: 19, amountCop: 300_000 },
  ],
  alerts: ['1 cierre de caja por aprobar.'],
};

const ROSA: Employee = {
  id: 'e1',
  name: 'Rosa',
  position: 'Cocina',
  dailyPayCop: 60_000,
  isActive: true,
  debtCop: 50_000,
  lastPaidAt: null,
};

describe('gastos, nómina, resumen y contingencia (Fase 6)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DialogRef, useValue: { close: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
  });

  it('cálculos: pago neto, CSV para Excel y formato de papel con precios', () => {
    expect(netPay(60_000, 3, 10_000, 30_000)).toBe(160_000);
    const csv = summaryCsv(SUMMARY);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"Ganancia estimada";157000');
    expect(csv).toContain('"Ana";2;17000');
    const paper = JSON.stringify(contingencyLines('Continental', BOOT.menu.categories));
    expect(paper).toContain('COMANDA DE PAPEL');
    expect(paper).toMatch(/3\.700/);
  });

  it('resumen: cifras, alertas y cómo se llega a la ganancia; accesible', async () => {
    const fixture = TestBed.createComponent(AdminHomePage);
    await tick();
    const req = http.expectOne((r) => r.url.startsWith('/api/reports/summary'));
    expect(req.request.url).toMatch(/from=\d{4}-\d{2}-\d{2}&to=/);
    req.flush(SUMMARY);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t).toContain('1 cierre de caja por aprobar.');
    expect(t).toContain('Ganancia estimada');
    expect(t).toContain('$ 157.000');
    expect(t).toContain('1. PERRO ×30');
    expect(t).toContain('Ana · 2 platos');
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Últimos 7 días').click();
    await tick();
    http.expectOne((r) => r.url.startsWith('/api/reports/summary')).flush(SUMMARY);
  }, 20_000);

  it('gasto: se registra en pesos y de la caja', async () => {
    const fixture = TestBed.createComponent(ExpensesPanel);
    await tick();
    http.expectOne((r) => r.url.startsWith('/api/expenses')).flush({ expenses: [] });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(await a11yViolations(el)).toEqual([]);
    type(el, '#gasto-desc', 'Hielo');
    type(el, '#gasto-valor', '8.000');
    button(el, 'Registrar gasto').click();
    const req = http.expectOne('/api/expenses');
    expect(req.request.body).toEqual({
      category: 'Insumos',
      description: 'Hielo',
      amountCop: 8_000,
      paidFrom: 'CAJA',
    });
    req.flush({ id: 'g1' });
    await tick();
    http.expectOne((r) => r.url.startsWith('/api/expenses')).flush({ expenses: [] });
  }, 20_000);

  it('nómina: muestra la deuda, calcula lo que recibe y paga con descuento', async () => {
    const fixture = TestBed.createComponent(PayrollPanel);
    await tick();
    http.expectOne('/api/payroll/employees').flush({ employees: [ROSA] });
    http.expectOne((r) => r.url.startsWith('/api/payroll/entries')).flush({ entries: [] });
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Debe: $ 50.000');
    const sel = el.querySelector<HTMLSelectElement>('#nom-empleado')!;
    sel.value = 'e1';
    sel.dispatchEvent(new Event('change'));
    type(el, '#nom-dias', '3');
    type(el, '#nom-bono', '10.000');
    type(el, '#nom-descuento', '30.000');
    await settle(fixture);
    expect(text(el)).toContain('Recibe $ 160.000');
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Pagar').click();
    const req = http.expectOne('/api/payroll/pay');
    expect(req.request.body).toEqual({
      employeeId: 'e1',
      days: 3,
      bonusCop: 10_000,
      deductCop: 30_000,
      paidFrom: 'CAJA',
    });
  }, 20_000);

  it('comanda de papel: anota platos de la carta y manda la hoja con su hora', async () => {
    const fixture = TestBed.createComponent(PaperDialog);
    await tick();
    http.expectOne('/api/bootstrap/mesero').flush(BOOT);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    type(el, '#papel-hoja', 'A-12');
    const mesa = el.querySelector<HTMLSelectElement>('#papel-mesa')!;
    mesa.value = 't7';
    mesa.dispatchEvent(new Event('change'));
    const first = el.querySelector<HTMLButtonElement>('[aria-label="Platos de la carta"] button')!;
    first.click();
    first.click();
    await settle(fixture);
    expect(text(el)).toMatch(/2 × /);
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Cargar hoja').click();
    const req = http.expectOne('/api/cash/paper-orders');
    expect(req.request.body).toMatchObject({ paperRef: 'A-12', type: 'MESA', tableId: 't7' });
    expect(req.request.body.lines[0].qty).toBe(2);
    expect(new Date(req.request.body.paperAt).getTime()).toBeLessThanOrEqual(Date.now());
  }, 20_000);
});
