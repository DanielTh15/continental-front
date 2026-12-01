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
        },
      ],
    },
  ],
};

describe('cocina (Fase 3)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('COCINA'));
  });

  it('el color de espera: a tiempo, se demora a los 10 min, atrasada a los 20', () => {
    expect(waitTone(9)).toBe('ok');
    expect(waitTone(10)).toBe('warn');
    expect(waitTone(20)).toBe('late');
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
