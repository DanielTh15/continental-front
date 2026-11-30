import { addItem, cartLines, lineKey, MAX_QTY, quickItem, readStoredCart, setQty } from './cart';
import { fakeCarta } from './testing';

const item = (over: Partial<Parameters<typeof addItem>[1]> = {}) => ({
  productId: 'p-especial',
  variantId: 'v-doble',
  modifierIds: ['m-bbq', 'm-queso'],
  qty: 1,
  note: '',
  ...over,
});

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('pedido local', () => {
  it('el mismo plato con las mismas opciones suma cantidad; con otras, va aparte', () => {
    let items = addItem([], item());
    items = addItem(items, item({ modifierIds: ['m-queso', 'm-bbq'], qty: 2 }));
    expect(items).toHaveLength(1);
    expect(items[0]!.qty).toBe(3);
    items = addItem(items, item({ modifierIds: ['m-rosada'] }));
    expect(items).toHaveLength(2);
    // La misma opción con otra nota para la cocina va aparte.
    items = addItem(items, item({ note: '  sin cebolla ' }));
    expect(items).toHaveLength(3);
    expect(items[2]!.note).toBe('sin cebolla');
  });

  it('nunca pasa del máximo por línea y en 0 quita la línea', () => {
    let items = addItem([], item({ qty: MAX_QTY }));
    items = addItem(items, item({ qty: 5 }));
    expect(items[0]!.qty).toBe(MAX_QTY);
    const key = lineKey(item());
    expect(setQty(items, key, 0)).toEqual([]);
    expect(setQty(items, key, 3)[0]!.qty).toBe(3);
  });

  it('calcula el precio con la carta vigente: variante + adicionales', () => {
    const [line] = cartLines([item({ qty: 2 })], fakeCarta());
    expect(line!.unitCop).toBe(14000 + 0 + 1500);
    expect(line!.totalCop).toBe(31000);
    expect(line!.modifiers.map((m) => m.name)).toEqual(['BBQ', 'QUESO']);
  });

  it('descarta en silencio lo que ya no existe o se agotó', () => {
    const lines = cartLines(
      [
        item(),
        item({ productId: 'p-borrado' }),
        item({ variantId: 'v-vieja' }),
        item({ modifierIds: ['m-ya-no'] }),
        { productId: 'p-agotado', variantId: 'p-agotado-v', modifierIds: [], qty: 1, note: '' },
      ],
      fakeCarta(),
    );
    expect(lines.map((l) => l.productId)).toEqual(['p-especial']);
  });

  it('el + agrega directo solo si no hay nada que elegir', () => {
    const carta = fakeCarta();
    const groups = new Map(carta.modifierGroups.map((g) => [g.id, g]));
    const [perros, burgers] = carta.categories;
    // Sencillo: un tamaño y adicionales opcionales.
    expect(quickItem(perros!.products[0]!, groups)).toEqual({
      productId: 'p-sencillo',
      variantId: 'p-sencillo-v',
      modifierIds: [],
      qty: 1,
      note: '',
    });
    // Especial: dos tamaños y salsa obligatoria. Gemelo: agotado.
    expect(quickItem(burgers!.products[0]!, groups)).toBeNull();
    expect(quickItem(perros!.products[2]!, groups)).toBeNull();
  });

  it('lee lo guardado solo si tiene la forma correcta', () => {
    const ok = JSON.stringify({ v: 1, items: [item(), { productId: 3 }, item({ qty: -1 })] });
    expect(readStoredCart(memoryStorage({ 'carta:demo:pedido': ok }), 'demo')).toEqual([item()]);
    expect(readStoredCart(memoryStorage({ 'carta:demo:pedido': '{roto' }), 'demo')).toEqual([]);
    expect(
      readStoredCart(
        memoryStorage({ 'carta:demo:pedido': JSON.stringify({ v: 9, items: [item()] }) }),
        'demo',
      ),
    ).toEqual([]);
    expect(readStoredCart(memoryStorage(), 'otro')).toEqual([]);
    expect(readStoredCart(undefined, 'demo')).toEqual([]);
    // Lo guardado antes de la nota para la cocina sigue sirviendo.
    const { note: _note, ...old } = item();
    const before = JSON.stringify({ v: 1, items: [old] });
    expect(readStoredCart(memoryStorage({ 'carta:demo:pedido': before }), 'demo')).toEqual([
      item(),
    ]);
  });
});
