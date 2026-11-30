import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { CartaApp } from './app';
import { fakeCarta } from './testing';

/** jsdom no trae <dialog> modal: lo justo para abrir y cerrar. */
function polyfillDialog() {
  const proto = HTMLDialogElement.prototype as HTMLDialogElement & { __polyfilled?: boolean };
  if (proto.__polyfilled) return;
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  proto.__polyfilled = true;
}

async function a11yViolations(el: Element): Promise<string[]> {
  const result = await axe.run(el, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  );
}

const text = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

async function settle(fixture: { whenStable: () => Promise<unknown> }) {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }
}

function buttonWith(root: ParentNode, label: string): HTMLButtonElement {
  const b = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
    (x) => x.getAttribute('aria-label') === label || text(x).startsWith(label),
  );
  if (!b) throw new Error(`No hay botón "${label}"`);
  return b;
}

async function render(response: () => Promise<Response>) {
  polyfillDialog();
  localStorage.clear();
  const fetchMock = vi.fn(response);
  vi.stubGlobal('fetch', fetchMock);
  const fixture = TestBed.createComponent(CartaApp);
  await settle(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement, fetchMock };
}

const ok = () => Promise.resolve(new Response(JSON.stringify(fakeCarta()), { status: 200 }));

describe('carta pública', () => {
  beforeEach(() => history.replaceState(null, '', '/c/demo'));
  afterEach(() => vi.unstubAllGlobals());

  it('muestra la portada, las categorías y los platos con su precio', async () => {
    const { el, fetchMock } = await render(ok);
    expect(fetchMock).toHaveBeenCalledWith('/api/public/carta/demo', expect.anything());
    expect(text(el.querySelector('h1'))).toBe('FAST FOOD DEMO');
    expect([...el.querySelectorAll('section h2')].map(text)).toEqual(['Perros', 'Hamburguesas']);
    const cards = [...el.querySelectorAll('carta-product-card')].map(text);
    expect(cards[0]).toBe('SencilloEl clásico de la calle.$3.700');
    expect(cards[2]).toContain('Agotado');
    expect(cards[3]).toBe('Especial Fast FoodDoble carne y tocineta.desde $10.000');
    // La portada usa la foto del plato con descripción y deja abrirlo.
    expect(text(el.querySelector('header'))).toContain('En la foto: Especial Fast Food $10.000');
    // Sin foto: respaldo con el dibujo de la categoría.
    expect(el.querySelector('carta-product-card use')?.getAttribute('href')).toBe(
      'iconos.svg#perro',
    );
    // Las fotos de los platos se cargan cuando se acercan a la pantalla.
    const img = el.querySelector<HTMLImageElement>('carta-product-card img')!;
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('srcset')).toContain('suizo-l.webp 1200w');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('el detalle exige lo obligatorio, suma adicionales y arma el pedido', async () => {
    const { fixture, el } = await render(ok);
    const card = [...el.querySelectorAll<HTMLButtonElement>('carta-product-card button')].find(
      (b) => text(b).startsWith('Especial'),
    )!;
    card.click();
    await settle(fixture);
    const dialog = el.querySelector<HTMLDialogElement>('carta-product-detail dialog')!;
    expect(dialog.open).toBe(true);
    expect(text(dialog.querySelector('h2'))).toBe('Especial Fast Food');
    expect(text(dialog)).toContain('Elige 1');

    // Sin salsa no se puede agregar: dice qué falta.
    buttonWith(dialog, 'Agregar').click();
    await settle(fixture);
    expect(text(dialog.querySelector('[role="alert"]'))).toBe('Te falta elegir: Salsa.');
    expect(dialog.open).toBe(true);

    const pick = (label: string) => {
      const l = [...dialog.querySelectorAll('label')].find((x) => text(x).startsWith(label))!;
      l.querySelector('input')!.click();
    };
    pick('Doble');
    pick('BBQ');
    pick('Queso');
    pick('Tocineta');
    await settle(fixture);
    // Hasta 2 adicionales: el tercero queda deshabilitado.
    const huevo = [...dialog.querySelectorAll('label')].find((x) => text(x).startsWith('Huevo'))!;
    expect(huevo.querySelector('input')!.disabled).toBe(true);
    buttonWith(dialog, 'Uno más').click();
    await settle(fixture);
    expect(text(buttonWith(dialog, 'Agregar'))).toBe('Agregar $35.000'); // (14.000 + 1.500 + 2.000) × 2
    expect(await a11yViolations(dialog)).toEqual([]);

    buttonWith(dialog, 'Agregar').click();
    await settle(fixture);
    expect(dialog.open).toBe(false);
    expect(text(el.querySelector('[aria-live="polite"].sr-only'))).toBe(
      'Agregado: 2 Especial Fast Food. Tu pedido va en $35.000.',
    );
    expect(text(buttonWith(el, '2'))).toContain('Ver pedido de 2 platos');

    // El pedido queda guardado en este teléfono.
    const saved = JSON.parse(localStorage.getItem('carta:demo:pedido')!);
    expect(saved.items).toEqual([
      {
        productId: 'p-especial',
        variantId: 'v-doble',
        modifierIds: ['m-bbq', 'm-queso', 'm-tocineta'],
        qty: 2,
      },
    ]);

    // Hoja del pedido: detalle de la línea, total y el aviso de que pronto se pedirá desde la mesa.
    buttonWith(el, '2').click();
    await settle(fixture);
    const sheet = el.querySelector<HTMLDialogElement>('dialog[aria-labelledby="hoja-titulo"]')!;
    expect(sheet.open).toBe(true);
    expect(text(sheet)).toContain('Especial Fast FoodDoble. BBQ, Queso, Tocineta$35.000');
    buttonWith(sheet, 'Hacer el pedido').click();
    await settle(fixture);
    expect(text(sheet)).toContain(
      'Pronto podrás pedir desde tu mesa. Por ahora, muéstrale esta pantalla al mesero.',
    );
    expect(await a11yViolations(sheet)).toEqual([]);

    buttonWith(sheet, 'Uno menos').click();
    await settle(fixture);
    expect(text(sheet)).toContain('$17.500');
  });

  it('un plato agotado se puede ver pero no agregar', async () => {
    const { fixture, el } = await render(ok);
    [...el.querySelectorAll<HTMLButtonElement>('carta-product-card button')]
      .find((b) => text(b).includes('Gemelo'))!
      .click();
    await settle(fixture);
    const dialog = el.querySelector<HTMLDialogElement>('carta-product-detail dialog')!;
    expect(text(dialog)).toContain('Agotado por hoy');
    expect([...dialog.querySelectorAll('button')].some((b) => text(b).startsWith('Agregar'))).toBe(
      false,
    );
  });

  it('recupera el pedido guardado al volver a abrir la carta', async () => {
    polyfillDialog();
    vi.stubGlobal('fetch', vi.fn(ok));
    localStorage.setItem(
      'carta:demo:pedido',
      JSON.stringify({
        v: 1,
        items: [
          { productId: 'p-sencillo', variantId: 'p-sencillo-v', modifierIds: [], qty: 3 },
          { productId: 'p-borrado', variantId: 'x', modifierIds: [], qty: 1 },
        ],
      }),
    );
    const fixture = TestBed.createComponent(CartaApp);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(buttonWith(el, '3'))).toContain('$11.100');
    expect(JSON.parse(localStorage.getItem('carta:demo:pedido')!).items).toHaveLength(1);
  });

  it('una carta que no existe lo dice y no ofrece reintentar', async () => {
    const { el } = await render(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ message: 'No encontramos esta carta. Revisa la dirección.' }),
          {
            status: 404,
          },
        ),
      ),
    );
    expect(text(el.querySelector('h1'))).toBe('Esta carta no existe');
    expect(text(el.querySelector('main'))).toContain(
      'No encontramos esta carta. Revisa la dirección.',
    );
    expect(el.querySelector('main button')).toBeNull();
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('sin conexión ofrece intentar de nuevo', async () => {
    let fail = true;
    const { fixture, el, fetchMock } = await render(() =>
      fail ? Promise.reject(new TypeError('offline')) : ok(),
    );
    expect(text(el.querySelector('h1'))).toBe('No cargó la carta');
    fail = false;
    buttonWith(el, 'Intentar de nuevo').click();
    await settle(fixture);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(text(el.querySelector('h1'))).toBe('FAST FOOD DEMO');
  });

  it('sin código en la dirección explica cómo llegar a la carta', async () => {
    history.replaceState(null, '', '/');
    const { el, fetchMock } = await render(ok);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(text(el.querySelector('main'))).toContain('Escanea el código QR de tu mesa');
  });
});
