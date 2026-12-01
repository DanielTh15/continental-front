import type { CartLine } from './cart';
import { mesaFromSearch, QrOrder, type QrRequest, toLines } from './qr-order';

const LINE = {
  key: 'k',
  productId: 'p1',
  variantId: 'v1',
  modifierIds: ['m1', 'm1'],
  qty: 2,
  note: ' sin cebolla ',
  unitCop: 7700,
  totalCop: 15400,
} as unknown as CartLine;

const REQ: QrRequest = {
  id: 'r1',
  ticket: 7,
  lines: [],
  status: 'PENDIENTE',
  table: 'Mesa 4',
  totalCop: 15400,
  orderNumber: null,
  rejectReason: null,
  createdAt: '2026-11-30T12:00:00Z',
  expiresAt: '2026-11-30T12:20:00Z',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

describe('pedir desde la mesa (QR)', () => {
  it('el código de la mesa sale de ?mesa= y solo si tiene la forma de uno', () => {
    expect(mesaFromSearch('?mesa=3F9A1C2B')).toBe('3f9a1c2b');
    expect(mesaFromSearch('?mesa=<script>')).toBeNull();
    expect(mesaFromSearch('')).toBeNull();
  });

  it('lo que se manda no lleva precios y repite la adición por unidad', () => {
    expect(toLines([LINE])).toEqual([
      { variantId: 'v1', qty: 2, modifierIds: ['m1', 'm1'], notes: 'sin cebolla' },
    ]);
  });

  it('con pedidos apagados no se puede pedir; sin número de mesa no se envía', async () => {
    const fetchFn = vi.fn(async () => json(200, { label: 'Mesa 4', ordering: false }));
    const qr = new QrOrder('demo', 'abcdef12', fetchFn, memoryStorage());
    await qr.init();
    expect(qr.table()?.label).toBe('Mesa 4');
    expect(qr.canOrder()).toBe(false);
    const noTable = new QrOrder('demo', null, fetchFn, memoryStorage());
    expect(await noTable.send([LINE])).toBe(false);
    expect(noTable.error()).toMatch(/número de tu mesa/);
  });

  it('QR único: pregunta si se puede pedir, manda el número escrito y lo recuerda', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchFn = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url).endsWith('/pedir')) return json(200, { ordering: true });
      bodies.push(JSON.parse(String(init?.body)));
      return json(201, REQ);
    });
    const storage = memoryStorage();
    const qr = new QrOrder('demo', null, fetchFn as typeof fetch, storage);
    await qr.init();
    expect(qr.canOrder()).toBe(true);
    qr.mesaNumero.set(' 4 ');
    expect(await qr.send([LINE])).toBe(true);
    expect(bodies[0]).toMatchObject({ mesaNumero: '4' });
    expect(bodies[0]).not.toHaveProperty('mesa');
    expect(storage.getItem('carta:demo:mesa')).toBe('4');
    qr.stop();
    const again = new QrOrder('demo', null, fetchFn as typeof fetch, storage);
    storage.removeItem('carta:demo:solicitud');
    await again.init();
    expect(again.mesaNumero()).toBe('4');
  });

  it('un reintento tras un error usa la misma clave; un carrito distinto, otra', async () => {
    const bodies: { key: string }[] = [];
    let fail = true;
    const fetchFn = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      if (fail) throw new TypeError('red');
      return json(201, REQ);
    });
    const storage = memoryStorage();
    const qr = new QrOrder('demo', null, fetchFn as typeof fetch, storage);
    qr.mesaNumero.set('4');
    expect(await qr.send([LINE])).toBe(false);
    expect(qr.error()).toMatch(/No hay conexión/);
    fail = false;
    expect(await qr.send([LINE])).toBe(true);
    expect(bodies[0]!.key).toBe(bodies[1]!.key);
    expect(qr.request()?.status).toBe('PENDIENTE');
    expect(qr.waiting()).toBe(true);
    expect(storage.getItem('carta:demo:solicitud')).toBe('r1');
    qr.stop();

    fail = true;
    await qr.send([LINE]);
    await qr.send([{ ...LINE, qty: 3 } as CartLine]);
    expect(bodies[2]!.key).not.toBe(bodies[3]!.key);
    qr.stop();
  });

  it('al volver a abrir la carta recupera el pedido enviado y su estado', async () => {
    const storage = memoryStorage();
    storage.setItem('carta:demo:solicitud', 'r1');
    const fetchFn = vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes('/pedidos/r1')
        ? json(200, { ...REQ, status: 'APROBADO', orderNumber: 12 })
        : json(200, { label: 'Mesa 4', ordering: true }),
    );
    const qr = new QrOrder('demo', 'abcdef12', fetchFn as typeof fetch, storage);
    await qr.init();
    expect(qr.request()).toMatchObject({ status: 'APROBADO', orderNumber: 12 });
    qr.dismiss();
    expect(qr.request()).toBeNull();
    expect(storage.getItem('carta:demo:solicitud')).toBeNull();
  });
});
