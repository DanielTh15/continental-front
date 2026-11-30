import { codeFromPath, coverPhoto, fetchCarta, priceFrom } from './carta-source';
import { categoryIcon } from './photo';
import { fakeCarta, photo, product } from './testing';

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

  it('la portada usa la foto del restaurante, si no la de un plato con descripción', () => {
    const carta = fakeCarta();
    // Suizo tiene foto sin descripción, Especial tiene ambas; Gemelo está agotado.
    expect(coverPhoto(carta)?.product?.id).toBe('p-especial');
    carta.restaurant.cover = photo('portada');
    expect(coverPhoto(carta)).toEqual({ photo: photo('portada'), product: null });
    const plain = fakeCarta();
    plain.categories = [{ ...plain.categories[0]!, products: [product({ id: 'x', name: 'X' })] }];
    expect(coverPhoto(plain)).toBeNull();
  });

  it('el precio de la tarjeta es el más bajo y avisa si varía', () => {
    const [, burgers] = fakeCarta().categories;
    expect(priceFrom(burgers!.products[0]!)).toEqual({ cop: 10000, varies: true });
    expect(priceFrom(product({ id: 'a', name: 'A' }))).toEqual({ cop: 3700, varies: false });
  });

  it('cada categoría tiene su dibujo de respaldo', () => {
    expect(categoryIcon('PERROS')).toBe('perro');
    expect(categoryIcon('HAMBURGUESAS')).toBe('hamburguesa');
    expect(categoryIcon('JUGOS NATURALES')).toBe('jugo');
    expect(categoryIcon('PATACONES')).toBe('patacon');
    expect(categoryIcon('Patacón')).toBe('patacon');
    expect(categoryIcon('SALCHIPAPAS')).toBe('papas');
    expect(categoryIcon('POSTRES')).toBe('plato');
  });
});
