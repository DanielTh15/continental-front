import type { CartLine } from './cart';
import {
  Delivery,
  type DeliveryRequest,
  emptyForm,
  feeFor,
  formProblem,
  parsePesos,
  whatsappText,
  whatsappUrl,
} from './delivery';
import { type DeliveryInfo, loadDeliveryInfo, modoFromSearch } from './delivery-info';

const INFO: DeliveryInfo = {
  enabled: true,
  whatsapp: '573001234567',
  feeCop: 5000,
  minOrderCop: 0,
  zones: [{ name: 'Laureles', feeCop: 6000 }],
};

const LINE = {
  key: 'k',
  productId: 'p1',
  variantId: 'v1',
  modifierIds: [],
  qty: 2,
  note: '',
  unitCop: 5700,
  totalCop: 11400,
} as unknown as CartLine;

const REQ: DeliveryRequest = {
  id: 'r1',
  ticket: 12,
  status: 'PENDIENTE',
  table: null,
  totalCop: 11400,
  orderNumber: null,
  rejectReason: null,
  createdAt: '2026-12-02T12:00:00Z',
  expiresAt: '2026-12-02T14:00:00Z',
  lines: [
    {
      productName: 'Hamburguesa',
      variantName: 'Doble',
      qty: 2,
      modifiers: ['Queso'],
      notes: 'sin cebolla',
      lineTotalCop: 11400,
    },
    {
      productName: 'Gaseosa',
      variantName: 'Único',
      qty: 1,
      modifiers: [],
      notes: null,
      lineTotalCop: 0,
    },
  ],
  customerName: 'Ana Gómez',
  delivery: {
    phone: '3005551234',
    address: 'Calle 10 # 20-30',
    zone: 'Laureles',
    reference: 'Casa azul',
    payment: 'EFECTIVO',
    cashForCop: 50000,
  },
  deliveryFeeCop: 6000,
  grandTotalCop: 17400,
  whatsapp: '573001234567',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('domicilios por link', () => {
  it('reconoce cómo entró el cliente', () => {
    expect(modoFromSearch('?domicilio')).toBe('domicilio');
    expect(modoFromSearch('?modo=domicilio')).toBe('domicilio');
    expect(modoFromSearch('?mesa=3f9a1c')).toBe('mesa');
    expect(modoFromSearch('?modo=mesa')).toBe('mesa');
    expect(modoFromSearch('')).toBeNull();
  });

  it('el costo depende del barrio (sin tildes ni mayúsculas); otro barrio paga el general', () => {
    expect(feeFor(INFO, ' laureles ')).toBe(6000);
    expect(feeFor(INFO, 'Belén')).toBe(5000);
    expect(feeFor(INFO, '')).toBe(5000);
  });

  it('dice qué falta en el formulario, en orden', () => {
    const f = { ...emptyForm() };
    expect(formProblem(f, INFO, 10000)).toMatch(/nombre/);
    f.name = 'Ana';
    expect(formProblem(f, INFO, 10000)).toMatch(/celular/);
    f.phone = '300 555 1234';
    expect(formProblem(f, INFO, 10000)).toMatch(/dirección/);
    f.address = 'Calle 10 # 20-30';
    expect(formProblem(f, INFO, 10000)).toMatch(/barrio/);
    f.zone = 'Laureles';
    expect(formProblem(f, INFO, 10000)).toMatch(/pagar/);
    f.payment = 'EFECTIVO';
    f.cashFor = '5.000';
    expect(formProblem(f, INFO, 10000)).toMatch(/cubrir/);
    f.cashFor = '$50.000';
    expect(formProblem(f, INFO, 10000)).toBeNull();
    expect(parsePesos('$50.000')).toBe(50000);
  });

  it('arma el mensaje de WhatsApp con todo el pedido y el cambio', () => {
    const text = whatsappText(REQ, 'Continental');
    expect(text).toContain('*Nuevo domicilio #12* - Continental');
    expect(text).toContain('*Dirección:* Calle 10 # 20-30');
    expect(text).toContain('*Barrio:* Laureles');
    expect(text).toContain('2x Hamburguesa (Doble, Queso) - $11.400');
    expect(text).toContain('Nota: sin cebolla');
    expect(text).toContain('1x Gaseosa - $0');
    expect(text).toContain('*Total: $17.400*');
    expect(text).toContain('pago con $50.000 (cambio $32.600)');
    const url = whatsappUrl('+57 300 123 4567', text);
    expect(url.startsWith('https://wa.me/573001234567?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1]!)).toBe(text);
  });

  it('envía con una clave, recuerda los datos y no envía si falta algo', async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as unknown as Storage;
    const fetchMock = vi.fn(async () => json(201, REQ));
    const d = new Delivery('demo', INFO, fetchMock as unknown as typeof fetch, storage);
    d.init();
    expect(await d.send([LINE], 11400)).toBeNull();
    expect(d.error()).toMatch(/nombre/);
    expect(fetchMock).not.toHaveBeenCalled();
    d.patch({
      name: 'Ana Gómez',
      phone: '300 555 1234',
      address: 'Calle 10 # 20-30',
      zone: 'Laureles',
      payment: 'TRANSFERENCIA',
    });
    const r = await d.send([LINE], 11400);
    expect(r?.grandTotalCop).toBe(17400);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/public/carta/demo/domicilios');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      customerName: 'Ana Gómez',
      payment: 'TRANSFERENCIA',
      cashForCop: null,
    });
    expect(body.key).toMatch(/-/);
    // La próxima vez los datos ya están (sin la forma de pago).
    const again = new Delivery('demo', INFO, fetchMock as unknown as typeof fetch, storage);
    again.init();
    expect(again.form()).toMatchObject({ name: 'Ana Gómez', zone: 'Laureles', payment: null });
  });

  it('el mensaje de error del servidor llega al cliente', async () => {
    const d = new Delivery(
      'demo',
      INFO,
      (async () =>
        json(422, {
          message: 'El pedido mínimo para domicilio es $30.000.',
        })) as unknown as typeof fetch,
      undefined,
    );
    d.patch({
      name: 'Ana',
      phone: '3005551234',
      address: 'Calle 10 # 20',
      zone: 'Laureles',
      payment: 'TARJETA',
    });
    expect(await d.send([LINE], 11400)).toBeNull();
    expect(d.error()).toMatch(/mínimo/);
  });

  it('carga los ajustes; si no responde, la carta sigue sin domicilios', async () => {
    expect(
      await loadDeliveryInfo('demo', (async () => json(200, INFO)) as unknown as typeof fetch),
    ).toEqual(INFO);
    expect(
      await loadDeliveryInfo('demo', (async () => {
        throw new TypeError('offline');
      }) as unknown as typeof fetch),
    ).toBeNull();
  });
});
