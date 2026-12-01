import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { LineInput, OpenOrder, Order, QrRequest, WaiterProduct } from '../../core/api/types';

/** Respaldo por si se cae el aviso en vivo: cada cuánto se vuelve a pedir. */
export const ORDER_POLL_MS = 30_000;

/** Pedidos del mesero contra la API (precios siempre del servidor). */
@Service()
export class OrdersApi {
  private readonly http = inject(HttpClient);

  open() {
    return firstValueFrom(this.http.get<{ orders: OpenOrder[] }>('/api/orders/open'));
  }
  get(id: string) {
    return firstValueFrom(this.http.get<Order>(`/api/orders/${id}`));
  }
  create(
    key: string,
    body: {
      type: 'MESA' | 'LLEVAR' | 'DOMICILIO';
      tableId?: string;
      customerName?: string;
      delivery?: { phone: string; address: string; reference: string | null; feeCop: number };
      lines: LineInput[];
    },
  ) {
    return firstValueFrom(
      this.http.post<Order>('/api/orders', body, { headers: { 'Idempotency-Key': key } }),
    );
  }
  /** Crear pedido o agregar platos, con su clave de idempotencia (la misma en cada reintento). */
  post(url: string, key: string, body: unknown) {
    return firstValueFrom(
      this.http.post<Order>(url, body, { headers: { 'Idempotency-Key': key } }),
    );
  }
  addLines(orderId: string, key: string, lines: LineInput[]) {
    return firstValueFrom(
      this.http.post<Order>(
        `/api/orders/${orderId}/lines`,
        { lines },
        { headers: { 'Idempotency-Key': key } },
      ),
    );
  }
  requestBill(orderId: string) {
    return firstValueFrom(this.http.post<Order>(`/api/orders/${orderId}/request-bill`, {}));
  }
  voidLine(orderId: string, lineId: string, reason: string) {
    return firstValueFrom(
      this.http.post<Order>(`/api/orders/${orderId}/lines/${lineId}/void`, { reason }),
    );
  }
  deliver(orderId: string, lineId: string) {
    return firstValueFrom(
      this.http.post<Order>(`/api/orders/${orderId}/lines/${lineId}/deliver`, {}),
    );
  }

  /** Mover (una mesa) o unir mesas (varias). */
  setTables(orderId: string, tableIds: string[]) {
    return firstValueFrom(this.http.post<Order>(`/api/orders/${orderId}/tables`, { tableIds }));
  }

  // Pedidos que hicieron los clientes desde la carta (QR), por aprobar.
  qrRequests() {
    return firstValueFrom(this.http.get<{ requests: QrRequest[] }>('/api/qr-requests'));
  }
  approveQr(id: string) {
    return firstValueFrom(this.http.post<Order>(`/api/qr-requests/${id}/approve`, {}));
  }
  rejectQr(id: string, reason: string) {
    return firstValueFrom(this.http.post(`/api/qr-requests/${id}/reject`, { reason }));
  }
}

/** A dónde va lo que el mesero está armando. */
export type DraftTarget =
  | { kind: 'mesa'; tableId: string; label: string }
  | { kind: 'llevar' }
  | {
      kind: 'domicilio';
      customerName: string;
      delivery: { phone: string; address: string; reference: string | null; feeCop: number };
    }
  | { kind: 'pedido'; orderId: string; label: string };

export interface DraftLine {
  /** Id local (para quitar o cambiar la cantidad). */
  key: string;
  product: WaiterProduct;
  variant: { id: string; name: string; priceCop: number };
  /** Adiciones con sus unidades (2× salchicha); el precio es por unidad. */
  modifiers: { id: string; name: string; priceDeltaCop: number; qty: number }[];
  qty: number;
  notes: string;
}

export const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (+c ^ ((Math.random() * 16) >> (+c / 4))).toString(16),
  );

export const unitPrice = (l: Pick<DraftLine, 'variant' | 'modifiers'>) =>
  l.variant.priceCop + l.modifiers.reduce((s, m) => s + m.priceDeltaCop * m.qty, 0);

/** «Queso, 2× Salchicha». */
export const modifiersLabel = (ms: { name: string; qty?: number }[]) =>
  ms.map((m) => ((m.qty ?? 1) > 1 ? `${m.qty}× ${m.name}` : m.name)).join(', ');

/**
 * El pedido que el mesero está armando en el celular, antes de enviarlo a cocina. La clave de envío
 * (Idempotency-Key) se crea al primer intento y se reutiliza en los reintentos: si la red se cae
 * justo después de que la API lo guardó, reintentar no duplica el pedido.
 */
@Service()
export class OrderDraft {
  readonly target = signal<DraftTarget | null>(null);
  readonly lines = signal<DraftLine[]>([]);
  readonly customerName = signal('');
  /** Clave del envío en curso (se borra cuando la API confirma). */
  readonly sendKey = signal<string | null>(null);

  readonly count = computed(() => this.lines().reduce((s, l) => s + l.qty, 0));
  readonly total = computed(() => this.lines().reduce((s, l) => s + l.qty * unitPrice(l), 0));

  /** Cambia de mesa o pedido: lo armado para otro destino se descarta. */
  start(target: DraftTarget) {
    const cur = this.target();
    if (JSON.stringify(cur) === JSON.stringify(target)) return;
    this.target.set(target);
    this.clear();
  }

  add(line: Omit<DraftLine, 'key'>) {
    const same = this.lines().find(
      (l) =>
        l.variant.id === line.variant.id &&
        l.notes === line.notes &&
        l.modifiers.map((m) => `${m.id}:${m.qty}`).join() ===
          line.modifiers.map((m) => `${m.id}:${m.qty}`).join(),
    );
    if (same) this.setQty(same.key, same.qty + line.qty);
    else this.lines.update((ls) => [...ls, { ...line, key: newKey() }]);
    this.sendKey.set(null);
  }

  setQty(key: string, qty: number) {
    this.lines.update((ls) =>
      qty <= 0
        ? ls.filter((l) => l.key !== key)
        : ls.map((l) => (l.key === key ? { ...l, qty: Math.min(qty, 99) } : l)),
    );
    this.sendKey.set(null);
  }

  clear() {
    this.lines.set([]);
    this.customerName.set('');
    this.sendKey.set(null);
  }

  toInput(): LineInput[] {
    return this.lines().map((l) => ({
      variantId: l.variant.id,
      qty: l.qty,
      // La API cuenta las unidades repitiendo el id.
      modifierIds: l.modifiers.flatMap((m) => Array<string>(m.qty).fill(m.id)),
      notes: l.notes.trim() || null,
    }));
  }
}

/** El tamaño solo se muestra cuando dice algo (un plato de una sola variante se llama «Único»). */
export const showVariant = (name: string | null | undefined) =>
  !!name && !/^(único|unico|normal)$/i.test(name.trim());
