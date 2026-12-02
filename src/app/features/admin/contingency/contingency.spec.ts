import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import type { ContingencyDay, Ingredient, PaymentMethod } from '../../../core/api/types';
import { printSheets } from '../../../core/print/sheet';
import { navFor } from '../../../shell/app-shell';
import { buildSheet, DENOMINATIONS, hhmmOf, isoAt } from './contingency-forms';
import { ContingencyDayPage } from './day.page';
import { ContingencyPage } from './contingency.page';

const ING: Ingredient[] = [
  {
    id: 'i1',
    name: 'Pan perro',
    unit: 'und',
    minQty: 0,
    unitCostMilli: 0,
    stockQty: 3,
    valueCop: 0,
    low: false,
    isActive: true,
  },
  {
    id: 'i2',
    name: 'Viejo',
    unit: 'g',
    minQty: 0,
    unitCostMilli: 0,
    stockQty: 0,
    valueCop: 0,
    low: false,
    isActive: false,
  },
];
const METHODS: PaymentMethod[] = [
  { id: 'm1', name: 'Efectivo', isCash: true, feeBp: 0, sort: 1, isActive: true },
  { id: 'm2', name: 'Nequi', isCash: false, feeBp: 0, sort: 2, isActive: true },
];

const DAY: ContingencyDay = {
  id: 'd1',
  number: 3,
  status: 'BORRADOR',
  day: '2026-12-01',
  openedAt: '2026-12-01T15:00:00.000Z',
  closedAt: '2026-12-02T03:00:00.000Z',
  openingFloatCop: 50_000,
  countedCashCop: 54_000,
  notes: 'Sin luz',
  data: {
    sales: [
      {
        paperRef: 'P-1',
        paperAt: '2026-12-01T17:30:00.000Z',
        type: 'LLEVAR',
        customerName: 'Ana',
        lines: [{ variantId: 'v1', qty: 2 }],
        methodId: 'm1',
        tipCop: 0,
      },
    ],
    incomes: [],
    expenses: [],
    inventory: [],
  },
  loadedAt: null,
  summary: null,
};

describe('modo contingencia', () => {
  it('horas de Colombia: «13:05» del día va y vuelve igual', () => {
    const iso = isoAt('2026-12-01', '13:05');
    expect(iso).toBe('2026-12-01T13:05:00-05:00');
    expect(hhmmOf(new Date(iso).toISOString())).toBe('13:05');
  });

  it('los formatos traen los insumos activos, los billetes y los medios de pago', () => {
    const data = { boot: null, ingredients: ING, methods: METHODS };
    const inv = buildSheet('inventario', data);
    expect(inv.tables[0]!.rows!.map((r) => r[0])).toEqual(['Pan perro']);
    const cierre = buildSheet('cierre', data);
    expect(cierre.tables[0]!.rows!.length).toBe(DENOMINATIONS.length);
    expect(cierre.tables[1]!.rows!.map((r) => r[0])).toEqual(['Efectivo', 'Nequi']);
  });

  it('imprime cada formato en su página, con texto (sin HTML de los datos)', () => {
    const root = printSheets('Continental <b>', [
      buildSheet('pedidos', { boot: null, ingredients: [], methods: METHODS }),
      buildSheet('ingresos-egresos', { boot: null, ingredients: [], methods: [] }),
    ]);
    expect(root.classList.contains('sheet')).toBe(true);
    expect(root.querySelectorAll('.page').length).toBe(2);
    expect(root.querySelector('.brand')!.textContent).toBe('Continental <b>');
    expect(root.querySelector('b')).toBeNull();
    expect(root.querySelectorAll('tr.blank').length).toBeGreaterThan(20);
    root.remove();
  });

  it('el administrador lo ve en su menú', () => {
    expect(navFor('ADMIN', false).some((n) => n.path === '/admin/contingencia')).toBe(true);
    expect(navFor('CAJERO', false).some((n) => n.path === '/admin/contingencia')).toBe(false);
  });

  describe('pantallas', () => {
    let http: HttpTestingController;
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
    });

    it('inicio: formatos para imprimir y jornadas en papel, accesible', async () => {
      const fixture = TestBed.createComponent(ContingencyPage);
      TestBed.tick();
      http.expectOne('/api/contingency/days').flush({
        days: [
          {
            id: 'd1',
            number: 3,
            status: 'BORRADOR',
            day: '2026-12-01',
            salesCount: 4,
            incomesCount: 1,
            expensesCount: 2,
            inventoryCount: 0,
            updatedAt: '2026-12-02T00:00:00Z',
            loadedAt: null,
          },
        ],
      });
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('Cierre de caja');
      expect(el.textContent).toContain('Jornada 3');
      expect(el.textContent).toContain('Borrador: falta cargar');
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('jornada: lista los pedidos y al revisar muestra el efectivo esperado y el sobrante', async () => {
      const fixture = TestBed.createComponent(ContingencyDayPage);
      fixture.componentRef.setInput('id', 'd1');
      TestBed.tick();
      http.expectOne('/api/contingency/days/d1').flush(DAY);
      http.expectOne('/api/bootstrap/mesero').flush({
        version: '1',
        tenant: { name: 'Continental' },
        menu: {
          categories: [
            {
              id: 'c1',
              name: 'Perros',
              color: '#000',
              products: [
                {
                  id: 'p1',
                  name: 'Perro',
                  description: null,
                  isSoldOut: false,
                  variants: [{ id: 'v1', name: 'Único', priceCop: 3_700 }],
                  modifierGroupIds: [],
                },
              ],
            },
          ],
          modifierGroups: [],
        },
        zones: [],
      });
      http.expectOne('/api/inventory').flush({ ingredients: ING, soldWithoutRecipe: [] });
      http.expectOne('/api/payment-methods').flush(METHODS);
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;
      const tab = (label: string) =>
        [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) =>
          b.textContent?.includes(label),
        )!;

      expect((el.querySelector('#cd-abre') as HTMLInputElement).value).toBe('10:00');
      tab('Pedidos').click();
      await fixture.whenStable();
      expect(el.textContent).toContain('Hoja P-1');
      expect(el.textContent).toContain('2 × Perro');
      expect(el.textContent).toMatch(/7\.400/);
      expect(await a11yViolations(el)).toEqual([]);

      tab('Revisar').click();
      await fixture.whenStable();
      [...el.querySelectorAll('button')]
        .find((b) => b.textContent?.includes('Revisar totales'))!
        .click();
      http.expectOne('/api/contingency/days/d1/preview').flush({
        salesCount: 1,
        salesCop: 7_400,
        tipsCop: 0,
        cashSalesCop: 7_400,
        incomesCop: 0,
        expensesCop: 0,
        expensesFromCashCop: 0,
        inventoryMoves: 0,
        openingFloatCop: 50_000,
        expectedCashCop: 57_400,
        countedCashCop: 54_000,
        differenceCop: -3_400,
      });
      await fixture.whenStable();
      expect(el.textContent).toContain('Faltante');
      expect(el.textContent).toMatch(/57\.400/);
      expect(await a11yViolations(el)).toEqual([]);
      http.verify();
    });
  });
});
