import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, settle, text, type } from '../../../../testing/dom';
import type { FloorZone, PaymentMethod } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { MethodDialog, PaymentMethodsPage } from '../payments/payment-methods.page';
import { TablesDialog } from './floor.dialogs';
import { freeSpot } from './floor-plan';
import { FloorPage, nextTableNumber } from './floor.page';

const ZONES: FloorZone[] = [
  {
    id: 'z1',
    name: 'Salón',
    sort: 0,
    isActive: true,
    tables: [
      {
        id: 't1',
        zoneId: 'z1',
        label: 'Mesa 1',
        seats: 2,
        sort: 0,
        isActive: true,
        qrToken: 'abc123def456',
        posX: 10,
        posY: 20,
      },
      {
        id: 't2',
        zoneId: 'z1',
        label: 'Mesa 2',
        seats: 4,
        sort: 1,
        isActive: true,
        qrToken: 'abc123def457',
        posX: null,
        posY: null,
      },
      {
        id: 't3',
        zoneId: 'z1',
        label: 'Mesa 12',
        seats: 4,
        sort: 2,
        isActive: false,
        qrToken: 'abc123def458',
        posX: null,
        posY: null,
      },
    ],
  },
  { id: 'z2', name: 'Terraza', sort: 1, isActive: true, tables: [] },
];

const METHODS: PaymentMethod[] = [
  { id: 'm1', name: 'Efectivo', isCash: true, feeBp: 0, sort: 0, isActive: true },
  { id: 'm2', name: 'Datáfono', isCash: false, feeBp: 299, sort: 1, isActive: true },
];

/** Diálogo suelto con sus datos y un DialogRef que anota con qué se cerró. */
function renderDialog<T>(component: Type<T>, data: unknown) {
  const closed: (string | undefined)[] = [];
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: DIALOG_DATA, useValue: data },
      { provide: DialogRef, useValue: { close: (r?: string) => closed.push(r) } },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, http, closed };
}

describe('salón y medios de pago (administración)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
  });

  it('salón: zonas con sus mesas, puestos activos y accesible', async () => {
    const fixture = TestBed.createComponent(FloorPage);
    TestBed.tick();
    http.expectOne('/api/floor').flush({ zones: ZONES });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t).toContain('2 mesas activas · 6 puestos');
    expect(t).toContain('Mesa 12');
    expect(t).toContain('desactivada');
    expect(t).toContain('Esta zona no tiene mesas.');
    expect(await a11yViolations(el)).toEqual([]);

    button(el, 'Desactivar Mesa 2').click();
    const req = http.expectOne('/api/floor/tables/t2');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush({});
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/floor').flush({ zones: ZONES });
  });

  it('plano: mueve una mesa con las flechas, ubica otra y guarda solo lo que cambió', async () => {
    const fixture = TestBed.createComponent(FloorPage);
    TestBed.tick();
    http.expectOne('/api/floor').flush({ zones: ZONES });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Ver plano').click();
    await fixture.whenStable();
    expect(text(el)).toContain('Sin ubicar');
    const mesa1 = el.querySelector<HTMLButtonElement>('[aria-label="Mesa 1, 2 puestos"]')!;
    mesa1.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    button(el, '+ Mesa 2').click();
    await fixture.whenStable();
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Guardar plano').click();
    const req = http.expectOne('/api/floor/layout');
    expect(req.request.body).toEqual({
      positions: [
        { id: 't1', posX: 12, posY: 20 },
        { id: 't2', posX: 4, posY: 6 },
      ],
    });
    req.flush({ updated: 2 });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/floor').flush({ zones: ZONES });
  }, 20_000);

  it('plano: el lugar libre salta las mesas ya ubicadas', () => {
    expect(freeSpot([])).toEqual({ x: 4, y: 6 });
    expect(freeSpot([{ x: 4, y: 6 }])).toEqual({ x: 20, y: 6 });
  });

  it('la numeración de mesas nuevas sigue a la más alta de todo el salón', () => {
    expect(nextTableNumber(ZONES)).toBe(13);
    expect(nextTableNumber([])).toBe(1);
  });

  it('agregar mesas: muestra cuáles se crean y manda el rango', async () => {
    const { fixture, el, http, closed } = renderDialog(TablesDialog, {
      zone: ZONES[1],
      nextNumber: 13,
    });
    expect(text(el)).toContain('Se crean de Mesa 13 a Mesa 16.');
    type(el, '#mesas-cantidad', '2');
    await fixture.whenStable();
    expect(text(el)).toContain('Se crean de Mesa 13 a Mesa 14.');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const req = http.expectOne('/api/floor/tables/bulk');
    expect(req.request.body).toEqual({
      zoneId: 'z2',
      prefix: 'Mesa',
      from: 13,
      count: 2,
      seats: 4,
    });
    req.flush([]);
    await settle(fixture);
    expect(closed).toEqual(['2 mesas agregadas a Terraza.']);
  });

  it('medios de pago: orden con número de tecla y comisión en porcentaje', async () => {
    const fixture = TestBed.createComponent(PaymentMethodsPage);
    TestBed.tick();
    http.expectOne('/api/payment-methods').flush(METHODS);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t).toContain('1. Efectivo');
    expect(t).toContain('Efectivo · se cuenta al cerrar · comisión 0 %');
    expect(t).toContain('2. Datáfono');
    expect(t).toContain('comisión 2,99 %');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('nuevo medio: la comisión se escribe en % y viaja en puntos básicos', async () => {
    const { fixture, el, http, closed } = renderDialog(MethodDialog, {});
    type(el, '#medio-nombre', 'Nequi');
    type(el, '#medio-comision', '2,999');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectNone('/api/payment-methods');
    expect(text(el)).toContain('Escribe un porcentaje, ej.: 2,99');
    type(el, '#medio-comision', '1,5');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const req = http.expectOne('/api/payment-methods');
    expect(req.request.body).toEqual({ name: 'Nequi', feeBp: 150, isCash: false });
    req.flush({});
    await settle(fixture);
    expect(closed).toEqual(['Nequi creado.']);
  });
});
