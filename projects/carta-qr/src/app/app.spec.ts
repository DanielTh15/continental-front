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
const sections = (el: HTMLElement) =>
  [...el.querySelectorAll('section[data-category] h2')].map(text);

describe('carta pública', () => {
  beforeEach(() => history.replaceState(null, '', '/c/demo'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.documentElement.removeAttribute('style');
  });

  it('muestra el encabezado, el destacado, las categorías y los platos', async () => {
    const { el, fetchMock } = await render(ok);
    expect(fetchMock).toHaveBeenCalledWith('/api/public/carta/demo', expect.anything());
    expect(text(el.querySelector('header h1'))).toBe('FAST FOOD DEMO');
    expect(text(el.querySelector('header'))).toContain('Mira la carta y arma tu pedido');
    expect(el.querySelector('header input[type="search"]')).not.toBeNull();
    // Destacado: el plato con foto y descripción.
    const featured = text(el.querySelector('carta-featured'));
    expect(featured).toContain('EL FAVORITO DE LA CASA');
    expect(featured).toContain('Especial Fast Food');
    expect(featured).toContain('$10.000');
    expect(sections(el)).toEqual(['Perros', 'Hamburguesas', 'Adiciones']);
    expect(text(el.querySelector('section[data-category] p'))).toBe('3 platos');
    // Los chips llevan la ruta de la carta: con <base href="/">, '#cat-x' saldría de ella.
    for (const link of el.querySelectorAll('nav a'))
      expect(link.getAttribute('href')).toMatch(/^\/c\/demo#cat-/);
    const cards = [...el.querySelectorAll('carta-product-card')].map(text);
    expect(cards[0]).toBe('Sencillo El clásico de siempre.$3.700 Agregar');
    expect(cards[2]).toBe('Gemelo Agotado');
    // Sin foto: recuadro con la cámara, sin texto. Con foto: carga diferida.
    expect(el.querySelector('carta-product-card carta-photo svg')).not.toBeNull();
    const img = el.querySelectorAll<HTMLImageElement>('carta-product-card img')[0]!;
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('srcset')).toContain('suizo-l.webp 1200w');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('aplica la apariencia elegida por el administrador y la recuerda para la próxima vez', async () => {
    const carta = fakeCarta();
    carta.theme = { fondo: 'oscura', color: 'verde' };
    await render(() => Promise.resolve(new Response(JSON.stringify(carta), { status: 200 })));
    const root = document.documentElement.style;
    expect(root.getPropertyValue('--carta-background')).toBe('#141211');
    expect(root.getPropertyValue('--carta-primary')).toBe('#4ade80');
    expect(root.colorScheme).toBe('dark');
    const saved = JSON.parse(localStorage.getItem('carta:demo:tema')!);
    expect(saved).toMatchObject({ v: 1, dark: true });
  });

  it('mientras carga muestra un esqueleto con las medidas de la carta', async () => {
    const { el } = await render(() => new Promise<Response>(() => {}));
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(text(el.querySelector('[role="status"]'))).toBe('Cargando la carta…');
    expect(el.querySelectorAll('.skeleton').length).toBeGreaterThan(10);
  });

  it('con un solo destacado no es carrusel', async () => {
    const { el } = await render(ok);
    expect(el.querySelector('[aria-roledescription="carrusel"]')).toBeNull();
    expect(el.querySelectorAll('carta-featured [aria-label^="Ver plato"]').length).toBe(0);
  });

  it('carrusel de destacados: puntos, avance cada 5 s, pausa con el botón y con el mouse', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q }));
    const carta = fakeCarta();
    carta.featured = ['p-suizo', 'p-especial'];
    const { fixture, el } = await render(() =>
      Promise.resolve(new Response(JSON.stringify(carta), { status: 200 })),
    );
    const region = el.querySelector<HTMLElement>('[aria-roledescription="carrusel"]')!;
    expect(region.getAttribute('aria-label')).toBe('Platos destacados');
    const slides = [...region.querySelectorAll<HTMLElement>('[aria-roledescription="plato"]')];
    expect(slides.map((s) => s.getAttribute('aria-label'))).toEqual(['1 de 2', '2 de 2']);
    const current = () => region.querySelector('[aria-current="true"]')!.getAttribute('aria-label');
    expect(current()).toBe('Ver plato 1: Suizo');
    expect(slides[1]!.hasAttribute('inert')).toBe(true);
    expect(await a11yViolations(region)).toEqual([]);

    vi.advanceTimersByTime(5000);
    await settle(fixture);
    expect(current()).toBe('Ver plato 2: Especial Fast Food');
    expect(slides[0]!.hasAttribute('inert')).toBe(true);

    buttonWith(region, 'Pausar el carrusel').click();
    await settle(fixture);
    vi.advanceTimersByTime(15000);
    await settle(fixture);
    expect(current()).toBe('Ver plato 2: Especial Fast Food');
    // En pausa, los cambios se anuncian; mientras avanza solo, no.
    expect(region.querySelector('[aria-live]')!.getAttribute('aria-live')).toBe('polite');

    buttonWith(region, 'Reanudar el carrusel').click();
    region.dispatchEvent(new Event('mouseenter'));
    await settle(fixture);
    vi.advanceTimersByTime(15000);
    await settle(fixture);
    expect(current()).toBe('Ver plato 2: Especial Fast Food');
    region.dispatchEvent(new Event('mouseleave'));
    await settle(fixture);
    vi.advanceTimersByTime(5000);
    await settle(fixture);
    expect(current()).toBe('Ver plato 1: Suizo');

    buttonWith(region, 'Ver plato 2: Especial Fast Food').click();
    await settle(fixture);
    expect(current()).toBe('Ver plato 2: Especial Fast Food');
  });

  it('con "reducir movimiento" el carrusel no avanza solo', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }));
    const carta = fakeCarta();
    carta.featured = ['p-suizo', 'p-especial'];
    const { fixture, el } = await render(() =>
      Promise.resolve(new Response(JSON.stringify(carta), { status: 200 })),
    );
    const region = el.querySelector<HTMLElement>('[aria-roledescription="carrusel"]')!;
    expect(() => buttonWith(region, 'Pausar el carrusel')).toThrow();
    vi.advanceTimersByTime(20000);
    await settle(fixture);
    expect(region.querySelector('[aria-current="true"]')!.getAttribute('aria-label')).toBe(
      'Ver plato 1: Suizo',
    );
  });

  it('con Puntos Continental encendido, «Regístrate» va justo antes de «Iniciar sesión»', async () => {
    const { el } = await render((url?: unknown) =>
      String(url).endsWith('/clientes/programa')
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                enabled: true,
                copPerPoint: 1000,
                pointValueCop: 10,
                expiryMonths: 12,
                minRedeemPoints: 100,
              }),
              { status: 200 },
            ),
          )
        : ok(),
    );
    const logins = [...el.querySelectorAll<HTMLAnchorElement>('a[data-staff-login]')];
    expect(logins).toHaveLength(2);
    for (const login of logins) {
      const prev = login.previousElementSibling as HTMLElement | null;
      expect(prev?.tagName).toBe('BUTTON');
      expect(text(prev)).toBe('Regístrate');
    }
  });

  it('tiene «Iniciar sesión» para el personal y las adiciones al final, con precio', async () => {
    const { el } = await render(ok);
    const logins = [...el.querySelectorAll<HTMLAnchorElement>('a[data-staff-login]')];
    // Uno en el teléfono y otro en el escritorio (cada uno se oculta en el otro tamaño).
    expect(logins).toHaveLength(2);
    for (const login of logins) {
      expect(text(login)).toBe('Iniciar sesión');
      expect(login.getAttribute('href')).toBe('/login');
    }
    const all = [...el.querySelectorAll('section[data-category]')];
    const last = all.at(-1)!;
    expect(last.id).toBe('cat-adiciones');
    expect(text(last.querySelector('h2'))).toBe('Adiciones');
    expect(text(last)).toContain('Queso+$1.500');
    expect(text(last)).not.toContain('Bbq');
    expect(text([...el.querySelectorAll('a[data-chip]')].at(-1)!)).toBe('Adiciones');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('tocar una categoría lleva a su sección sin salir de la carta', async () => {
    const { fixture, el } = await render(ok);
    const scrolled: Element[] = [];
    const proto = Element.prototype as Element & { scrollIntoView?: unknown };
    const original = proto.scrollIntoView;
    proto.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      const chips = [...el.querySelectorAll<HTMLAnchorElement>('a[data-chip]')];
      const last = chips.at(-1)!;
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      last.dispatchEvent(click);
      await settle(fixture);
      expect(click.defaultPrevented).toBe(true);
      const id = last.dataset['chip'];
      expect(scrolled.map((x) => x.id)).toEqual([`cat-${id}`]);
      expect(last.getAttribute('aria-current')).toBe('true');
      expect(location.pathname).toBe('/c/demo');
    } finally {
      proto.scrollIntoView = original;
    }
  });

  it('el buscador filtra platos y categorías, y avisa si no hay nada', async () => {
    const { fixture, el } = await render(ok);
    const search = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'tocineta';
    search.dispatchEvent(new Event('input'));
    await settle(fixture);
    // La tocineta también es una adición: sale al final.
    expect(sections(el)).toEqual(['Hamburguesas', 'Adiciones']);
    expect(el.querySelector('carta-featured')).toBeNull();
    expect(text(el.querySelector('main [aria-live]'))).toBe('1 plato encontrado');
    search.value = 'pizza';
    search.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(text(el.querySelector('main'))).toContain('No encontramos “pizza” en la carta.');
  });

  it('el + agrega directo lo que no tiene opciones y abre el detalle de lo que sí', async () => {
    const { fixture, el } = await render(ok);
    buttonWith(el, 'Agregar Sencillo').click();
    await settle(fixture);
    expect(text(el.querySelector(':scope > p.sr-only[aria-live]'))).toBe(
      'Agregado: 1 Sencillo. Tu pedido va en $3.700.',
    );
    expect(text(buttonWith(el, '1'))).toBe('1Ver mi pedido1 producto$3.700');

    buttonWith(el, 'Agregar Especial Fast Food').click();
    await settle(fixture);
    expect(el.querySelector<HTMLDialogElement>('carta-product-detail dialog')!.open).toBe(true);
  });

  it('el detalle exige lo obligatorio, suma adicionales, guarda la nota y arma el pedido', async () => {
    const { fixture, el } = await render(ok);
    [...el.querySelectorAll<HTMLButtonElement>('carta-product-card h3 button')]
      .find((b) => text(b) === 'Especial Fast Food')!
      .click();
    await settle(fixture);
    const dialog = el.querySelector<HTMLDialogElement>('carta-product-detail dialog')!;
    expect(dialog.open).toBe(true);
    expect(text(dialog.querySelector('h2'))).toBe('Especial Fast Food');
    expect(text(dialog)).toContain('AdicionalesOpcional');

    buttonWith(dialog, 'Agregar').click();
    await settle(fixture);
    expect(text(dialog.querySelector('[role="alert"]'))).toBe('Te falta elegir: Salsa.');

    const pick = (label: string) =>
      [...dialog.querySelectorAll('label')]
        .find((x) => text(x).startsWith(label))!
        .querySelector('input')!
        .click();
    pick('Doble');
    pick('BBQ');
    pick('Queso');
    pick('Tocineta');
    await settle(fixture);
    const huevo = [...dialog.querySelectorAll('label')].find((x) => text(x).startsWith('Huevo'))!;
    expect(huevo.querySelector('input')!.disabled).toBe(true); // hasta 2 adicionales
    const note = dialog.querySelector<HTMLTextAreaElement>('textarea')!;
    note.value = 'Sin cebolla';
    note.dispatchEvent(new Event('input'));
    buttonWith(dialog, 'Uno más').click();
    await settle(fixture);
    // (14.000 + 1.500 + 2.000) × 2
    expect(text(buttonWith(dialog, 'Agregar'))).toBe('Agregar · $35.000');
    expect(await a11yViolations(dialog)).toEqual([]);

    buttonWith(dialog, 'Agregar').click();
    await settle(fixture);
    expect(dialog.open).toBe(false);
    expect(JSON.parse(localStorage.getItem('carta:demo:pedido')!).items).toEqual([
      {
        productId: 'p-especial',
        variantId: 'v-doble',
        modifierIds: ['m-bbq', 'm-queso', 'm-tocineta'],
        qty: 2,
        note: 'Sin cebolla',
      },
    ]);

    // Tu pedido (teléfono): detalle, nota, total, aviso y "Mostrar al mesero".
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    buttonWith(el, '2').click();
    await settle(fixture);
    const screen = el.querySelector<HTMLDialogElement>('dialog[aria-labelledby="hoja-titulo"]')!;
    expect(screen.open).toBe(true);
    const sheet = text(screen);
    expect(sheet).toContain('Tu pedido2 productos');
    expect(sheet).toContain('Doble. BBQ, Queso, Tocineta');
    expect(sheet).toContain('Nota: Sin cebolla');
    expect(sheet).toContain('Total$35.000');
    expect(sheet).toContain(
      'Muéstrale esta pantalla al mesero. Él toma tu pedido y lo pasa a la cocina.',
    );
    expect(await a11yViolations(screen)).toEqual([]);

    buttonWith(screen, 'Mostrar al mesero').click();
    await settle(fixture);
    const waiter = el.querySelector<HTMLDialogElement>('carta-waiter-view dialog')!;
    expect(waiter.open).toBe(true);
    expect(text(waiter)).toContain(
      '2 × Especial Fast Food Doble. BBQ, Queso, TocinetaNota: Sin cebolla',
    );
    expect(await a11yViolations(waiter)).toEqual([]);

    buttonWith(screen, 'Uno menos').click();
    await settle(fixture);
    expect(text(screen)).toContain('1 producto');
    expect(text(screen)).toContain('$17.500');
  });

  it('QR único: escribe su mesa, envía, ve su número corto y el detalle con adiciones', async () => {
    let status = 'PENDIENTE';
    const posted: unknown[] = [];
    const { fixture, el } = await render(async () => ok());
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/pedir')) return new Response(JSON.stringify({ ordering: true }));
      if (u.endsWith('/pedidos') && init?.method === 'POST') {
        posted.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify(req()), { status: 201 });
      }
      if (u.includes('/pedidos/r1')) return new Response(JSON.stringify(req()));
      return ok();
    });
    const req = () => ({
      id: 'r1',
      ticket: 7,
      lines: [
        {
          productName: 'SENCILLO',
          variantName: 'Único',
          qty: 1,
          modifiers: ['2× Queso'],
          notes: null,
          lineTotalCop: 3700,
        },
      ],
      status,
      table: 'Mesa 4',
      totalCop: 3700,
      orderNumber: status === 'APROBADO' ? 12 : null,
      rejectReason: null,
      createdAt: '2026-11-30T12:00:00Z',
      expiresAt: '2026-11-30T12:20:00Z',
    });
    vi.stubGlobal('fetch', fetchMock);
    // Recarga con los pedidos encendidos.
    fixture.destroy();
    const again = TestBed.createComponent(CartaApp);
    await settle(again);
    const root = again.nativeElement as HTMLElement;
    buttonWith(root, 'Agregar Sencillo').click();
    await settle(again);
    const sheet = root.querySelector('aside#pedido')!;
    // Sin el número de la mesa no se envía.
    buttonWith(sheet, 'Enviar pedido').click();
    await settle(again);
    expect(posted).toEqual([]);
    expect(text(sheet)).toContain('Escribe el número de tu mesa');
    const mesa = sheet.querySelector<HTMLInputElement>('input#panel-mesa')!;
    expect(text(sheet.querySelector('label[for="panel-mesa"]'))).toBe('Número de tu mesa');
    mesa.value = '4';
    mesa.dispatchEvent(new Event('input'));
    await settle(again);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    buttonWith(sheet, 'Reintentar envío').click();
    await settle(again);
    expect(posted).toEqual([
      {
        key: expect.any(String),
        mesaNumero: '4',
        lines: [{ variantId: expect.any(String), qty: 1, modifierIds: [], notes: null }],
      },
    ]);
    const status1 = text(root.querySelector('carta-order-status'));
    expect(status1).toContain('Pedido enviado');
    expect(status1).toContain('Tu número de pedido: 7');
    expect(status1).toContain('1× Sencillo');
    expect(status1).toContain('+ 2× Queso');
    expect(status1).not.toContain('Único');
    expect(text(sheet)).toContain('Aún no has elegido nada');
    expect(await a11yViolations(root.querySelector('carta-order-status')!)).toEqual([]);

    status = 'APROBADO';
    await vi.advanceTimersByTimeAsync(5_000);
    await settle(again);
    expect(text(root.querySelector('carta-order-status'))).toContain('Pedido confirmado');
    expect(text(root.querySelector('carta-order-status'))).toContain('Tu número de pedido: 7');
    buttonWith(root, 'Entendido').click();
    await settle(again);
    expect(root.querySelector('carta-order-status')).toBeNull();
    void el;
    again.destroy();
  });

  it('un plato agotado se puede ver pero no agregar', async () => {
    const { fixture, el } = await render(ok);
    expect(() => buttonWith(el, 'Agregar Gemelo')).toThrow();
    [...el.querySelectorAll<HTMLButtonElement>('carta-product-card h3 button')]
      .find((b) => text(b) === 'Gemelo')!
      .click();
    await settle(fixture);
    const dialog = el.querySelector<HTMLDialogElement>('carta-product-detail dialog')!;
    expect(text(dialog)).toContain('Agotado por hoy');
    expect(dialog.querySelector('textarea')).toBeNull();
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
          { productId: 'p-borrado', variantId: 'x', modifierIds: [], qty: 1, note: '' },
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
          { status: 404 },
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
    // La carta se pidió dos veces (las otras llamadas son de Puntos Continental, pedidos y domicilios).
    const carta = (fetchMock.mock.calls as unknown[][]).filter(
      (c) =>
        !String(c[0]).includes('/clientes/') &&
        !String(c[0]).endsWith('/pedir') &&
        !String(c[0]).endsWith('/domicilios') &&
        !String(c[0]).endsWith('/reservas'),
    );
    expect(carta).toHaveLength(2);
    expect(text(el.querySelector('h1'))).toBe('FAST FOOD DEMO');
  });

  it('en la raíz del sitio abre la carta principal del restaurante', async () => {
    history.replaceState(null, '', '/');
    const { el, fetchMock } = await render((url?: unknown) =>
      String(url) === '/api/public/principal'
        ? Promise.resolve(new Response(JSON.stringify({ code: 'demo' }), { status: 200 }))
        : ok(),
    );
    const urls = fetchMock.mock.calls.map((c) => String((c as unknown[])[0]));
    expect(urls.slice(0, 2)).toEqual(['/api/public/principal', '/api/public/carta/demo']);
    expect(text(el.querySelector('h1'))).toBe('FAST FOOD DEMO');
  });

  it('sin código en la dirección ni carta principal explica cómo llegar a la carta', async () => {
    history.replaceState(null, '', '/');
    const { el, fetchMock } = await render(() =>
      Promise.resolve(new Response(JSON.stringify({ code: null }), { status: 200 })),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(text(el.querySelector('main'))).toContain('Escanea el código QR del restaurante');
  });
});
