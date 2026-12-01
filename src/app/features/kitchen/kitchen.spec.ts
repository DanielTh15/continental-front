import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { button, settle, text } from '../../../testing/dom';
import type { KitchenBoard } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { KitchenHomePage } from './kitchen-home.page';
import { waitTone } from './kitchen.api';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import { RealtimeService } from '../../core/realtime/realtime.service';

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const BOARD: KitchenBoard = {
  stations: [
    { id: 's1', name: 'Plancha' },
    { id: 's2', name: 'Bebidas' },
  ],
  tickets: [
    {
      orderId: 'o2',
      number: 13,
      type: 'LLEVAR',
      tables: [],
      customerName: 'Juan',
      station: { id: 's1', name: 'Plancha' },
      batch: 1,
      firedAt: ago(3),
      lines: [
        {
          id: 'l3',
          productName: 'SENCILLO',
          variantName: 'Único',
          qty: 1,
          notes: null,
          modifiers: [],
          status: 'PENDIENTE',
          voidReason: null,
          voidedAfterStart: false,
        },
      ],
    },
    {
      orderId: 'o1',
      number: 12,
      type: 'MESA',
      tables: ['Mesa 7'],
      customerName: null,
      station: { id: 's1', name: 'Plancha' },
      batch: 1,
      firedAt: ago(25),
      lines: [
        {
          id: 'l1',
          productName: 'SENCILLO',
          variantName: 'Único',
          qty: 2,
          notes: 'sin cebolla',
          modifiers: ['Queso'],
          status: 'PREPARANDO',
          voidReason: null,
          voidedAfterStart: false,
        },
      ],
    },
  ],
  settings: { delayedMin: 10, lateMin: 20, bell: true },
};

describe('cocina (Fase 3)', () => {
  let http: HttpTestingController;
  let pushes: Subject<string>;

  beforeEach(() => {
    localStorage.clear();
    pushes = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RealtimeService, useValue: { on: () => pushes, live: signal(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('COCINA'));
  });

  it('el color de espera: por defecto se demora a los 8 min y atrasada a los 15; el admin lo cambia', () => {
    expect(waitTone(7)).toBe('ok');
    expect(waitTone(8)).toBe('warn');
    expect(waitTone(15)).toBe('late');
    const limits = { delayedMin: 10, lateMin: 20 };
    expect(waitTone(9, limits)).toBe('ok');
    expect(waitTone(10, limits)).toBe('warn');
    expect(waitTone(20, limits)).toBe('late');
  });

  it('un aviso en vivo recarga; avisa si cambian de mesa o anulan un plato, hasta «Visto»', async () => {
    const fixture = TestBed.createComponent(KitchenHomePage);
    http.expectOne('/api/kitchen').flush(BOARD);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('En vivo');
    const changed = structuredClone(BOARD);
    const tk = changed.tickets[1]!;
    tk.tables = ['Mesa 9'];
    tk.lines[0] = {
      ...tk.lines[0]!,
      status: 'ANULADO',
      voidReason: 'se fue el cliente',
      voidedAfterStart: true,
    };
    pushes.next('pedidos');
    http.expectOne('/api/kitchen').flush(changed);
    await settle(fixture);
    const t = text(el);
    expect(t).toContain('Cambió de mesa: antes Mesa 7, ahora Mesa 9');
    expect(t).toContain('Anularon 2× SENCILLO (ya se estaba preparando)');
    expect(t).toContain('Pedido anulado');
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Visto pedido 12').click();
    await settle(fixture);
    expect(text(el)).not.toContain('Cambió de mesa');
    expect(text(el)).not.toContain('Anularon');
    fixture.destroy();
  });

  it('letra grande para la TV, recordada en este equipo', async () => {
    const fixture = TestBed.createComponent(KitchenHomePage);
    http.expectOne('/api/kitchen').flush(BOARD);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Letra grande (TV)').click();
    await settle(fixture);
    expect(localStorage.getItem('pos:cocina:grande')).toBe('1');
    expect(text(el)).toContain('Letra normal');
    fixture.destroy();
  });

  it('comandas de la más antigua a la más nueva, con la espera en palabras, y «Listo» la marca', async () => {
    const fixture = TestBed.createComponent(KitchenHomePage);
    http.expectOne('/api/kitchen').flush(BOARD);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    const t = text(el);
    expect(t.indexOf('Mesa 7')).toBeLessThan(t.indexOf('Llevar · Juan'));
    expect(t).toContain('Atrasada');
    expect(t).toContain('A tiempo');
    expect(t).toContain('+ Queso');
    expect(t).toContain('sin cebolla');
    expect(t).not.toMatch(/\$/);
    expect(await a11yViolations(el)).toEqual([]);

    button(el, 'Listo SENCILLO').click();
    const req = http.expectOne('/api/kitchen/lines/l1/status');
    expect(req.request.body).toEqual({ status: 'LISTO' });
    req.flush({ updated: true });
    await settle(fixture);
    expect(text(el)).toContain('Esperando al mesero');

    button(el, 'Bebidas').click();
    http.expectOne('/api/kitchen?station=s2').flush({ ...BOARD, tickets: [] });
    await settle(fixture);
    expect(text(el)).toContain('Sin comandas');
    expect(localStorage.getItem('pos:cocina:estacion')).toBe('s2');
    fixture.destroy();
  });
});
