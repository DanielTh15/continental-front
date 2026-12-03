import {
  codeFromPath,
  resolveCode,
  featuredList,
  featuredProduct,
  fetchCarta,
  matches,
  priceFrom,
  slideList,
} from './carta-source';
import { fakeCarta, product } from './testing';

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('de dónde sale la carta', () => {
  it('lee el código del restaurante de la dirección', () => {
    expect(codeFromPath('/c/demo')).toBe('demo');
    expect(codeFromPath('/c/DEMO/')).toBe('demo');
    expect(codeFromPath('/c/la-brasa-2')).toBe('la-brasa-2');
    for (const bad of ['/', '/c/', '/c/demo/otra', '/c/../x', '/c/a b', '/menu/demo'])
      expect(codeFromPath(bad), bad).toBeNull();
  });

  it('pide la carta y distingue "no existe" de "no hay conexión"', async () => {
    const carta = fakeCarta();
    const calls: string[] = [];
    const ok = await fetchCarta('demo', ((url: string) => {
      calls.push(url);
      return json(200, carta);
    }) as typeof fetch);
    expect(calls).toEqual(['/api/public/carta/demo']);
    expect(ok).toEqual({ ok: true, carta });

    const missing = await fetchCarta('nada', (() =>
      json(404, { message: 'No encontramos esta carta.' })) as typeof fetch);
    expect(missing).toEqual({
      ok: false,
      kind: 'not-found',
      message: 'No encontramos esta carta.',
    });

    const offline = await fetchCarta('demo', (() =>
      Promise.reject(new TypeError('offline'))) as typeof fetch);
    expect(offline.ok === false && offline.kind).toBe('network');

    const down = await fetchCarta('demo', (() => json(503, {})) as typeof fetch);
    expect(down.ok === false && down.kind).toBe('network');
  });

  it('el destacado prefiere un plato con foto y descripción, y nunca uno agotado', () => {
    const carta = fakeCarta();
    // Suizo tiene foto sin descripción, Especial tiene ambas; Gemelo está agotado.
    expect(featuredProduct(carta)?.id).toBe('p-especial');
    carta.categories[1]!.products = [];
    expect(featuredProduct(carta)?.id).toBe('p-suizo');
    const plain = fakeCarta();
    plain.categories = [{ ...plain.categories[0]!, products: [product({ id: 'x', name: 'X' })] }];
    expect(featuredProduct(plain)?.id).toBe('x');
    plain.categories = [];
    expect(featuredProduct(plain)).toBeNull();
  });

  it('la portada usa los destacados del administrador, en su orden; si no hay, uno por la regla', () => {
    const carta = fakeCarta();
    expect(featuredList(carta).map((p) => p.id)).toEqual(['p-especial']);
    carta.featured = ['p-suizo', 'p-borrado', 'p-agotado', 'p-sencillo'];
    // Lo que ya no existe o se agotó no sale.
    expect(featuredList(carta).map((p) => p.id)).toEqual(['p-suizo', 'p-sencillo']);
  });

  it('las diapositivas: primero los recomendados de la casa, luego lo más pedido, sin repetir', () => {
    const carta = fakeCarta();
    carta.featured = ['p-suizo'];
    carta.popular = ['p-suizo', 'p-agotado', 'p-sencillo'];
    expect(slideList(carta).map((s) => [s.product.id, s.label])).toEqual([
      ['p-suizo', 'EL FAVORITO DE LA CASA'],
      ['p-sencillo', 'LO MÁS PEDIDO'],
    ]);
    carta.featured = [];
    carta.popular = [];
    expect(slideList(carta).map((s) => s.product.id)).toEqual(['p-especial']);
  });

  it('usa la petición que index.html ya empezó, una sola vez', async () => {
    const carta = fakeCarta();
    const g = globalThis as { __carta?: Promise<Response> };
    g.__carta = json(200, carta);
    const never = (() => Promise.reject(new Error('no debía pedirla otra vez'))) as typeof fetch;
    expect(await fetchCarta('demo', never)).toEqual({ ok: true, carta });
    expect(g.__carta).toBeUndefined();
  });

  it('el buscador encuentra por nombre, descripción o categoría, sin tildes ni mayúsculas', () => {
    const p = product({
      id: 'a',
      name: 'LOMITO ENCEBOLLADO',
      description: 'Con papas a la francesa',
    });
    for (const q of ['lomito', 'ENCEBOLLADO', 'papas', 'carnes', 'francésa', '  '])
      expect(matches(p, 'CARNES', q), q).toBe(true);
    expect(matches(p, 'CARNES', 'pollo')).toBe(false);
  });

  it('el precio de la tarjeta es el más bajo y avisa si varía', () => {
    const [, burgers] = fakeCarta().categories;
    expect(priceFrom(burgers!.products[0]!)).toEqual({ cop: 10000, varies: true, regular: null });
    expect(priceFrom(product({ id: 'a', name: 'A' }))).toEqual({
      cop: 3700,
      varies: false,
      regular: null,
    });
  });
});

describe('código de la carta en la raíz del sitio', () => {
  it('usa el de la dirección sin preguntar a la API', async () => {
    const f = vi.fn();
    expect(await resolveCode('/c/demo', f)).toBe('demo');
    expect(f).not.toHaveBeenCalled();
  });

  it('en «/» usa la carta principal; en otra ruta o si falla, ninguna', async () => {
    expect(await resolveCode('/', () => json(200, { code: 'continental' }))).toBe('continental');
    expect(await resolveCode('/', () => json(200, { code: null }))).toBeNull();
    expect(await resolveCode('/', () => json(500, {}))).toBeNull();
    expect(await resolveCode('/', () => Promise.reject(new Error('red')))).toBeNull();
    expect(await resolveCode('/menu', () => json(200, { code: 'x' }))).toBeNull();
  });
});
