import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, settle, text, type } from '../../../../testing/dom';
import type { MenuAdmin, MenuProduct } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { matchesProduct as matches } from '../../../core/format/search';
import { MenuPage } from './menu.page';
import { ProductDialog, type ProductDialogData } from './product.dialog';

const product = (over: Partial<MenuProduct>): MenuProduct => ({
  id: 'p1',
  categoryId: 'c1',
  name: 'SENCILLO',
  description: null,
  sort: 0,
  isActive: true,
  isSoldOut: false,
  variants: [{ id: 'v1', name: 'Único', priceCop: 3700, sort: 0, isActive: true }],
  modifierGroupIds: ['g1'],
  ...over,
});

const MENU: MenuAdmin = {
  version: 3,
  stations: [
    { id: 's1', name: 'Plancha', sort: 0, isActive: true },
    { id: 's2', name: 'Bebidas', sort: 1, isActive: true },
  ],
  categories: [
    {
      id: 'c1',
      name: 'PERROS',
      color: '#ef4444',
      stationId: 's1',
      sort: 0,
      isActive: true,
      products: [
        product({}),
        product({
          id: 'p2',
          name: 'SUIZO',
          sort: 1,
          isSoldOut: true,
          variants: [{ id: 'v2', name: 'Único', priceCop: 8500, sort: 0, isActive: true }],
        }),
      ],
    },
    {
      id: 'c2',
      name: 'JUGOS NATURALES',
      color: '#22c55e',
      stationId: null,
      sort: 1,
      isActive: true,
      products: [
        product({
          id: 'p3',
          categoryId: 'c2',
          name: 'JUGO DE MORA',
          modifierGroupIds: [],
          variants: [
            { id: 'v3', name: 'En agua', priceCop: 5000, sort: 0, isActive: true },
            { id: 'v4', name: 'En leche', priceCop: 6000, sort: 1, isActive: true },
          ],
        }),
      ],
    },
  ],
  modifierGroups: [
    {
      id: 'g1',
      name: 'Adicionales',
      minSelect: 0,
      maxSelect: 10,
      sort: 0,
      isActive: true,
      modifiers: [{ id: 'm1', name: 'Queso', priceDeltaCop: 2000, sort: 0, isActive: true }],
    },
    {
      id: 'g2',
      name: 'Término',
      minSelect: 1,
      maxSelect: 1,
      sort: 1,
      isActive: true,
      modifiers: [],
    },
  ],
};

describe('carta (administración)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(session = fakeSession('ADMIN')) {
    TestBed.inject(AuthStore).session.set(session);
    const fixture = TestBed.createComponent(MenuPage);
    TestBed.tick();
    http.expectOne('/api/menu').flush(MENU);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('muestra la categoría con sus precios en pesos, los agotados arriba y es accesible', async () => {
    const { el } = await render();
    const t = text(el);
    expect(t).toContain('Agotados ahora (1): SUIZO');
    expect(t).toContain('SENCILLO');
    expect(t).toContain('Único $ 3.700');
    expect(t).toContain('Adicionales: Adicionales');
    expect(t).toContain('Comandas a: Plancha');
    expect(t).not.toContain('JUGO DE MORA');
    expect(el.querySelector('[aria-current="true"]')!.textContent).toContain('PERROS');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('marcar agotado llama a la API y recarga la carta', async () => {
    const { fixture, el } = await render();
    button(el, 'Marcar agotado: SENCILLO').click();
    const req = http.expectOne('/api/menu/products/p1/sold-out');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ soldOut: true });
    req.flush(product({ isSoldOut: true }));
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/menu').flush(MENU);
  });

  it('subir un producto manda el orden nuevo de su lista', async () => {
    const { fixture, el } = await render();
    expect(button(el, 'Subir SENCILLO').disabled).toBe(true);
    button(el, 'Subir SUIZO').click();
    const req = http.expectOne('/api/menu/reorder');
    expect(req.request.body).toEqual({ kind: 'products', ids: ['p2', 'p1'] });
    req.flush({ updated: 2 });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/menu').flush(MENU);
  });

  it('la categoría sin estación lo avisa; buscar ignora tildes y encuentra en toda la carta', async () => {
    const { fixture, el } = await render();
    [...el.querySelectorAll<HTMLButtonElement>('nav button')][1]!.click();
    await fixture.whenStable();
    expect(text(el)).toContain('Sin estación');
    type(el, '#carta-buscar', 'jugo móra');
    await fixture.whenStable();
    expect(text(el)).toContain('1 producto encontrado');
    expect(text(el)).toContain('JUGO DE MORA');
    expect(text(el)).toContain('En agua $ 5.000');
  });

  it('pestañas con teclado; avisa del grupo que pide más opciones de las que tiene', async () => {
    const { fixture, el } = await render();
    const tabs = [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[1]);
    const t = text(el);
    expect(t).toContain('Queso · + $ 2.000');
    expect(t).toContain('Pide elegir al menos 1, pero tiene 0 opciones activas');
    expect(t).toContain('Elegir exactamente 1');
    expect(await a11yViolations(el)).toEqual([]);

    tabs[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    await fixture.whenStable();
    expect(text(el)).toContain('Recibe: PERROS');
  });

  it('en modo soporte se ve todo pero no hay botones de cambio', async () => {
    const { el } = await render(
      fakeSession('SUPER_ADMIN', {
        support: {
          tenantId: 't1',
          tenantName: 'FAST FOOD DEMO',
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    );
    const t = text(el);
    expect(t).toContain('Modo soporte');
    expect(t).toContain('SENCILLO');
    const labels = [...el.querySelectorAll('button')].map((b) => b.textContent!.trim());
    for (const forbidden of ['+ Producto', '+ Categoría', 'Editar', 'Agotado', 'Desactivar'])
      expect(labels).not.toContain(forbidden);
  });

  it('busca por palabras y prefijos, sin tildes ni mayúsculas', () => {
    const p = product({ name: 'HAMBURGUESA ESPECIAL', description: 'Con piña' });
    expect(matches(p, 'HAMBURGUESAS', 'hamb esp')).toBe(true);
    expect(matches(p, 'HAMBURGUESAS', 'pina')).toBe(true);
    expect(matches(p, 'HAMBURGUESAS', 'perro')).toBe(false);
  });
});

describe('formulario de producto', () => {
  let http: HttpTestingController;
  let closed: (string | undefined)[];

  function render(data: Partial<ProductDialogData> = {}) {
    closed = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DIALOG_DATA,
          useValue: {
            categoryId: 'c1',
            categories: MENU.categories,
            groups: MENU.modifierGroups,
            ...data,
          } satisfies ProductDialogData,
        },
        { provide: DialogRef, useValue: { close: (r?: string) => closed.push(r) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ProductDialog);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('crea con el precio leído en pesos y los adicionales elegidos', async () => {
    const { fixture, el } = render();
    type(el, '#producto-nombre', 'PERRO DOBLE');
    const price = el.querySelector<HTMLInputElement>('input[id^="variante-precio-"]')!;
    type(el, `#${price.id}`, '12500');
    await fixture.whenStable();
    expect(price.value).toBe('12.500');
    el.querySelector<HTMLInputElement>('fieldset:last-of-type input[type="checkbox"]')!.click();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const req = http.expectOne('/api/menu/products');
    expect(req.request.body).toEqual({
      categoryId: 'c1',
      name: 'PERRO DOBLE',
      description: '',
      variants: [{ name: 'Único', priceCop: 12500 }],
      modifierGroupIds: ['g1'],
    });
    req.flush(product({ name: 'PERRO DOBLE' }));
    await settle(fixture);
    expect(closed).toEqual(['PERRO DOBLE creado.']);
  });

  it('no envía precios con centavos ni sin nombre; lo explica en español', async () => {
    const { fixture, el } = render();
    const price = el.querySelector<HTMLInputElement>('input[id^="variante-precio-"]')!;
    type(el, `#${price.id}`, '12,5');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectNone('/api/menu/products');
    const t = text(el);
    expect(t).toContain('Escribe el nombre del producto');
    expect(t).toContain('Solo pesos, sin centavos (ej.: 12.500)');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('al editar guarda solo lo que cambió y desactiva al final (nunca queda sin precio)', async () => {
    const jugo = MENU.categories[1]!.products[0]!;
    const { fixture, el } = render({ product: jugo, categoryId: 'c2' });
    // Precio nuevo, cambio de precio en "En agua" y desactivar "En leche".
    button(el, '+ Otro precio').click();
    await fixture.whenStable();
    const names = el.querySelectorAll<HTMLInputElement>('input[id^="variante-nombre-"]');
    const prices = el.querySelectorAll<HTMLInputElement>('input[id^="variante-precio-"]');
    type(el, `#${names[2]!.id}`, 'Grande');
    type(el, `#${prices[2]!.id}`, '7.000');
    type(el, `#${prices[0]!.id}`, '5500');
    el.querySelectorAll<HTMLInputElement>('fieldset input[type="checkbox"]')[1]!.click();
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const post = http.expectOne('/api/menu/products/p3/variants');
    expect(post.request.body).toEqual({ name: 'Grande', priceCop: 7000 });
    post.flush(jugo);
    await settle(fixture);
    const price = http.expectOne('/api/menu/variants/v3');
    expect(price.request.body).toEqual({ priceCop: 5500 });
    price.flush(jugo);
    await settle(fixture);
    const off = http.expectOne('/api/menu/variants/v4');
    expect(off.request.body).toEqual({ isActive: false });
    off.flush(jugo);
    await settle(fixture);
    http.expectNone('/api/menu/products/p3');
    expect(closed).toEqual(['JUGO DE MORA guardado.']);
  });

  it('si todos los precios quedan desactivados, no deja guardar', async () => {
    const { fixture, el } = render({ product: product({}) });
    el.querySelector<HTMLInputElement>('fieldset input[type="checkbox"]')!.click();
    await fixture.whenStable();
    expect(text(el)).toContain('Deja al menos un precio activo.');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectNone(() => true);
  });
});
