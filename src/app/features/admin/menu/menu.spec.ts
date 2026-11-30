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
import { MAX_PHOTO_BYTES, photoProblem } from './product-photo';
import { ProductDialog, type ProductDialogData } from './product.dialog';

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];
const fileOf = (bytes: number[], name: string, size = bytes.length) =>
  new File([new Uint8Array(bytes), new Uint8Array(Math.max(0, size - bytes.length))], name);

/** Elige un archivo en el campo de foto, como lo haría una persona. */
function pickPhoto(el: HTMLElement, file: File) {
  const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
}

const product = (over: Partial<MenuProduct>): MenuProduct => ({
  id: 'p1',
  categoryId: 'c1',
  name: 'SENCILLO',
  description: null,
  photo: null,
  sort: 0,
  isActive: true,
  isSoldOut: false,
  featuredRank: null,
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

  it('destacar en la carta: se agrega al final, se ordena y se quita (hasta 5)', async () => {
    const { fixture, el } = await render();
    expect(text(el.querySelector('app-menu-featured')!)).toContain('0 de 5');
    button(el, 'Destacar en la carta: SUIZO').click();
    const add = http.expectOne('/api/menu/featured');
    expect(add.request.method).toBe('PUT');
    expect(add.request.body).toEqual({ productIds: ['p2'] });
    add.flush({ productIds: ['p2'] });
    await new Promise((r) => setTimeout(r));
    // La API es la fuente de verdad: con dos destacados, el panel los lista en su orden.
    const withFeatured = structuredClone(MENU);
    const [p1, p2] = withFeatured.categories[0]!.products;
    p1!.featuredRank = 2;
    p2!.featuredRank = 1;
    http.expectOne('/api/menu').flush(withFeatured);
    await fixture.whenStable();
    const panel = el.querySelector('app-menu-featured')!;
    expect(text(panel)).toContain('2 de 5');
    expect([...panel.querySelectorAll('li')].map((li) => text(li).trim())).toEqual([
      expect.stringContaining('SUIZO'),
      expect.stringContaining('SENCILLO'),
    ]);
    expect(text(el)).toContain('Destacado 1');
    expect(await a11yViolations(panel)).toEqual([]);

    button(panel as HTMLElement, 'Subir SENCILLO').click();
    const order = http.expectOne('/api/menu/featured');
    expect(order.request.body).toEqual({ productIds: ['p1', 'p2'] });
    order.flush({ productIds: ['p1', 'p2'] });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/menu').flush(withFeatured);
    await fixture.whenStable();

    button(panel as HTMLElement, 'Quitar de destacados: SUIZO').click();
    const remove = http.expectOne('/api/menu/featured');
    expect(remove.request.body).toEqual({ productIds: ['p1'] });
    remove.flush({ productIds: ['p1'] });
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/menu').flush(MENU);
  });

  it('con 5 destacados, los demás no ofrecen "Destacar"', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
    const full = structuredClone(MENU);
    const extra = [3, 4, 5, 6, 7].map((n, i) =>
      product({ id: `f${n}`, name: `DESTACADO ${n}`, featuredRank: i + 1, sort: n }),
    );
    full.categories[0]!.products.push(...extra);
    const fixture = TestBed.createComponent(MenuPage);
    TestBed.tick();
    http.expectOne('/api/menu').flush(full);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('5 de 5');
    expect(() => button(el, 'Destacar en la carta: SENCILLO')).toThrow();
    expect(button(el, 'Quitar de destacados: DESTACADO 3')).toBeTruthy();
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

describe('foto del producto', () => {
  it('acepta JPG, PNG y WebP por su contenido; rechaza otros archivos y los de más de 5 MB', async () => {
    expect(await photoProblem(fileOf(JPEG, 'a.jpg'))).toBeNull();
    expect(await photoProblem(fileOf(PNG, 'a.png'))).toBeNull();
    expect(await photoProblem(fileOf(WEBP, 'a.webp'))).toBeNull();
    // Un texto con nombre de foto no pasa: se mira el contenido, no la extensión.
    expect(await photoProblem(new File(['no soy una foto'], 'perro.jpg'))).toBe(
      'Solo se aceptan fotos JPG, PNG o WebP.',
    );
    expect(await photoProblem(fileOf(JPEG, 'gigante.jpg', MAX_PHOTO_BYTES + 1))).toContain('5 MB');
  });
});

describe('formulario de producto: foto', () => {
  let http: HttpTestingController;
  let closed: (string | undefined)[];
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = () => 'blob:vista-previa';
    URL.revokeObjectURL = () => undefined;
  });
  afterEach(() => {
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
  });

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

  it('elegir una foto la muestra y la sube al guardar (multipart, campo "foto")', async () => {
    const { fixture, el } = render({ product: product({}) });
    expect(text(el)).toContain('Sin foto, la carta usa el color de la categoría');
    pickPhoto(el, fileOf(JPEG, 'perro.jpg'));
    await settle(fixture);
    expect(el.querySelector<HTMLImageElement>('section img')!.getAttribute('src')).toBe(
      'blob:vista-previa',
    );
    expect(text(el)).toContain('Se sube al guardar.');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    const put = http.expectOne((r) => r.url === '/api/menu/products/p1/photo');
    expect(put.request.method).toBe('PUT');
    const body = put.request.body as FormData;
    expect((body.get('foto') as File).name).toBe('perro.jpg');
    put.flush(product({}));
    await settle(fixture);
    expect(closed).toEqual(['SENCILLO guardado.']);
  });

  it('un archivo que no es foto se explica y no se sube nada', async () => {
    const { fixture, el } = render({ product: product({}) });
    pickPhoto(el, new File(['hola'], 'perro.jpg'));
    await settle(fixture);
    expect(text(el)).toContain('Solo se aceptan fotos JPG, PNG o WebP.');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectNone(() => true);
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('quitar la foto la borra al guardar; al crear un producto con foto, se sube después de crearlo', async () => {
    const photo = { small: '/api/public/fotos/x-s.webp', large: '/api/public/fotos/x-l.webp' };
    const first = render({ product: product({ photo }) });
    expect(first.el.querySelector('section img')!.getAttribute('src')).toBe(photo.small);
    button(first.el, 'Quitar foto').click();
    await settle(first.fixture);
    expect(text(first.el)).toContain('Se quita al guardar.');
    first.el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(first.fixture);
    const del = http.expectOne('/api/menu/products/p1/photo');
    expect(del.request.method).toBe('DELETE');
    del.flush(product({}));
    await settle(first.fixture);

    TestBed.resetTestingModule();
    const { fixture, el } = render();
    type(el, '#producto-nombre', 'PERRO DOBLE');
    const price = el.querySelector<HTMLInputElement>('input[id^="variante-precio-"]')!;
    type(el, `#${price.id}`, '12500');
    pickPhoto(el, fileOf(PNG, 'doble.png'));
    await settle(fixture);
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    http.expectOne('/api/menu/products').flush(product({ id: 'nuevo', name: 'PERRO DOBLE' }));
    await settle(fixture);
    http.expectOne('/api/menu/products/nuevo/photo').flush(product({ id: 'nuevo' }));
    await settle(fixture);
    expect(closed).toEqual(['PERRO DOBLE creado.']);
  });
});
