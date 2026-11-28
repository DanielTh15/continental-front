import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { button, settle, text, type } from '../../../testing/dom';
import type { WaiterBootstrap, WaiterProduct } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession } from '../../core/auth/testing';
import { TablesHomePage } from './tables-home.page';
import { WaiterData } from './waiter-data';
import { priceLabel, WaiterMenuPage } from './waiter-menu.page';

const product = (over: Partial<WaiterProduct>): WaiterProduct => ({
  id: 'p1',
  name: 'SENCILLO',
  description: null,
  isSoldOut: false,
  variants: [{ id: 'v1', name: 'Único', priceCop: 3700 }],
  modifierGroupIds: [],
  ...over,
});

const BOOT: WaiterBootstrap = {
  version: 'c7-t1',
  tenant: { name: 'FAST FOOD DEMO' },
  theme: { preset: 'indigo', defaultMode: 'system', version: 1 },
  menu: {
    categories: [
      {
        id: 'c1',
        name: 'PERROS',
        color: '#ef4444',
        products: [
          product({}),
          product({
            id: 'p2',
            name: 'SUIZO',
            isSoldOut: true,
            variants: [{ id: 'v2', name: 'Único', priceCop: 8500 }],
          }),
        ],
      },
      {
        id: 'c2',
        name: 'JUGOS',
        color: '#22c55e',
        products: [
          product({
            id: 'p3',
            name: 'JUGO DE MORA',
            variants: [
              { id: 'v3', name: 'En agua', priceCop: 5000 },
              { id: 'v4', name: 'En leche', priceCop: 6000 },
            ],
          }),
        ],
      },
    ],
    modifierGroups: [],
  },
  zones: [
    {
      id: 'z1',
      name: 'Salón',
      tables: [
        { id: 't1', label: 'Mesa 1', seats: 2 },
        { id: 't7', label: 'Mesa 7', seats: 4 },
      ],
    },
    { id: 'z2', name: 'Terraza', tables: [{ id: 't9', label: 'Mesa 9', seats: 4 }] },
  ],
  frequentProductIds: [],
};

const KEY = 'pos:bootstrap:t1';

describe('mesero (Fase 2: consulta)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('MESERO'));
  });

  describe('copia en el equipo', () => {
    it('la primera vez descarga y guarda; la siguiente pinta la copia y pregunta con su versión', async () => {
      const data = TestBed.inject(WaiterData);
      const first = data.refresh();
      const req = http.expectOne('/api/bootstrap/mesero');
      expect(req.request.headers.has('If-None-Match')).toBe(false);
      req.flush(BOOT);
      await first;
      expect(data.state()).toBe('fresh');
      expect(JSON.parse(localStorage.getItem(KEY)!).version).toBe('c7-t1');

      // Otro arranque (memoria vacía): la copia está al instante y la API responde 304.
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
      TestBed.inject(AuthStore).session.set(fakeSession('MESERO'));
      const again = TestBed.inject(WaiterData);
      const second = again.refresh();
      expect(again.data()?.version).toBe('c7-t1');
      const req2 = http.expectOne('/api/bootstrap/mesero');
      expect(req2.request.headers.get('If-None-Match')).toBe('W/"c7-t1"');
      req2.flush(null, { status: 304, statusText: 'Not Modified' });
      await second;
      expect(again.state()).toBe('fresh');
      expect(again.data()?.zones).toHaveLength(2);
    });

    it('sin red sigue con la copia y lo dice', async () => {
      localStorage.setItem(KEY, JSON.stringify(BOOT));
      const data = TestBed.inject(WaiterData);
      const p = data.refresh();
      http.expectOne('/api/bootstrap/mesero').error(new ProgressEvent('error'));
      await p;
      expect(data.state()).toBe('offline');
      expect(data.data()?.version).toBe('c7-t1');
    });

    it('nunca muestra la copia de otro restaurante', async () => {
      localStorage.setItem('pos:bootstrap:otro', JSON.stringify(BOOT));
      const data = TestBed.inject(WaiterData);
      const p = data.refresh();
      expect(data.data()).toBeNull();
      http.expectOne('/api/bootstrap/mesero').error(new ProgressEvent('error'));
      await p;
      expect(data.data()).toBeNull();
    });
  });

  it('mesas: por zona, número grande, filtro por zona y accesible', async () => {
    const fixture = TestBed.createComponent(TablesHomePage);
    TestBed.tick();
    http.expectOne('/api/bootstrap/mesero').flush(BOOT);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Carta al día');
    expect(el.querySelector('[aria-label="Mesa 7, libre, 4 puestos"]')).not.toBeNull();
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Terraza').click();
    await fixture.whenStable();
    expect(el.querySelector('[aria-label="Mesa 7, libre, 4 puestos"]')).toBeNull();
    expect(el.querySelector('[aria-label="Mesa 9, libre, 4 puestos"]')).not.toBeNull();
  });

  it('carta: categorías, agotado con texto, varios precios y búsqueda sin tildes', async () => {
    const fixture = TestBed.createComponent(WaiterMenuPage);
    fixture.componentRef.setInput('mesa', 't7');
    TestBed.tick();
    http.expectOne('/api/bootstrap/mesero').flush(BOOT);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    let t = text(el);
    expect(t).toContain('Carta · Mesa 7');
    expect(t).toMatch(/SENCILLO\s*\$ 3\.700/);
    expect(t).toContain('Agotado');
    expect(await a11yViolations(el)).toEqual([]);

    type(el, '#carta-mesero-buscar', 'móra');
    await fixture.whenStable();
    t = text(el);
    expect(t).toContain('1 producto encontrado');
    expect(t).toContain('En agua $ 5.000 · En leche $ 6.000');

    type(el, '#carta-mesero-buscar', 'zzz');
    await fixture.whenStable();
    expect(text(el)).toContain('Nada coincide');
  });

  it('precio de la tarjeta: único o "desde"', () => {
    expect(priceLabel(product({}))).toBe('$ 3.700');
    expect(
      priceLabel(
        product({
          variants: [
            { id: 'a', name: 'Grande', priceCop: 9000 },
            { id: 'b', name: 'Pequeño', priceCop: 6000 },
          ],
        }),
      ),
    ).toBe('desde $ 6.000');
  });
});
