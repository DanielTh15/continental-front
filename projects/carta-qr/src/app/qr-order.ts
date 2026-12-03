import { computed, signal } from '@angular/core';
import type { CartLine } from './cart';

/** Mesa del QR: «Mesa 4» y si el restaurante recibe pedidos desde la carta. */
export interface QrTable {
  label: string;
  ordering: boolean;
}

export type QrStatus = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'VENCIDO';

/** Un plato del pedido enviado, con sus adiciones («2× Queso»). */
export interface QrRequestLine {
  productName: string;
  variantName: string;
  qty: number;
  modifiers: string[];
  notes: string | null;
  lineTotalCop: number;
}

/** El pedido enviado, tal como lo ve el cliente. */
export interface QrRequest {
  id: string;
  /** Número corto del pedido (1, 2, 3… cada día) para tenerlo a mano. */
  ticket: number | null;
  status: QrStatus;
  table: string | null;
  totalCop: number;
  orderNumber: number | null;
  rejectReason: string | null;
  /** Código de descuento usado (lo descuenta de los platos normales). */
  discount?: { code: string; percent: number; amountCop: number } | null;
  createdAt: string;
  expiresAt: string;
  lines: QrRequestLine[];
}

/** «?mesa=3f9a1c…» → el código de la mesa (o null si no hay o no tiene la forma de uno). */
export function mesaFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get('mesa')?.trim().toLowerCase() ?? '';
  return /^[a-f0-9]{6,32}$/.test(v) ? v : null;
}

export const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (+c ^ ((Math.random() * 16) >> (+c / 4))).toString(16),
  );

/** Lo que se manda: sin precios (los pone el servidor). Una adición repetida pide más unidades. */
export function toLines(lines: readonly CartLine[]) {
  return lines.map((l) => ({
    variantId: l.variantId,
    qty: l.qty,
    modifierIds: l.modifierIds,
    notes: l.note.trim() || null,
  }));
}

const OFFLINE = 'No hay conexión. Revisa el internet e inténtalo de nuevo; tu pedido sigue aquí.';

async function call<T>(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json' },
    });
  } catch {
    throw new Error(OFFLINE);
  }
  const body = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!res.ok)
    throw new Error(
      typeof body?.message === 'string'
        ? body.message
        : 'Algo salió mal. Inténtalo de nuevo o pídele al mesero.',
    );
  return body as T;
}

/**
 * Pedir desde la mesa. Hay un solo QR para todo el restaurante: el cliente escribe el número de su
 * mesa (se recuerda en el teléfono). Los QR viejos de cada mesa (?mesa=código) siguen sirviendo. El envío lleva una clave que se reutiliza en los reintentos (si la red se
 * cae justo después de llegar, no se duplica). El pedido enviado se recuerda en el teléfono y se
 * consulta hasta que el mesero lo apruebe o lo rechace.
 */
export class QrOrder {
  /** La mesa del QR viejo (fija); con el QR único es null y el cliente escribe `mesaNumero`. */
  readonly table = signal<QrTable | null>(null);
  /** El número de mesa que escribió el cliente. */
  readonly mesaNumero = signal('');
  readonly request = signal<QrRequest | null>(null);
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  /** El restaurante recibe pedidos desde la carta. */
  readonly ordering = signal(false);
  /** Se puede enviar desde aquí (el restaurante lo permite). */
  readonly canOrder = computed(() => this.ordering());
  /** Mientras el mesero no responde, no se envía otro (se agrega cuando él lo apruebe). */
  readonly waiting = computed(() => this.request()?.status === 'PENDIENTE');
  private key: string | null = null;
  private lastBody: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly code: string,
    private readonly mesa: string | null,
    private readonly fetchFn: typeof fetch = (...a) => fetch(...a),
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {}

  private get base() {
    return `/api/public/carta/${encodeURIComponent(this.code)}`;
  }
  private get storageKey() {
    return `carta:${this.code}:solicitud`;
  }
  private get mesaKey() {
    return `carta:${this.code}:mesa`;
  }

  /** Si se puede pedir (y la mesa del QR viejo) y, si había un pedido enviado, cómo va. */
  async init() {
    if (this.mesa) {
      try {
        const t = await call<QrTable>(this.fetchFn, `${this.base}/mesa/${this.mesa}`);
        this.table.set(t);
        this.ordering.set(t.ordering);
      } catch {
        this.table.set(null);
      }
    }
    if (!this.table()) {
      try {
        const r = await call<{ ordering: boolean }>(this.fetchFn, `${this.base}/pedir`);
        this.ordering.set(r?.ordering === true);
      } catch {
        this.ordering.set(false);
      }
    }
    this.mesaNumero.set(this.read(this.mesaKey) ?? '');
    const saved = this.read(this.storageKey);
    if (saved) await this.refresh(saved);
  }

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  /** Envía el pedido. Devuelve true si llegó (el carrito se puede vaciar). */
  async send(lines: readonly CartLine[], discountCode: string | null = null): Promise<boolean> {
    if (!lines.length || this.sending()) return false;
    const fixed = this.table() ? this.mesa : null;
    const numero = this.mesaNumero().trim();
    if (!fixed && !numero) {
      this.error.set('Escribe el número de tu mesa para enviar el pedido.');
      return false;
    }
    this.sending.set(true);
    this.error.set(null);
    // Reintentar lo mismo usa la misma clave; si el carrito cambió, es otro pedido.
    const body = JSON.stringify([fixed ?? numero, toLines(lines), discountCode]);
    if (body !== this.lastBody) this.key = null;
    this.lastBody = body;
    this.key ??= newKey();
    try {
      const r = await call<QrRequest>(this.fetchFn, `${this.base}/pedidos`, {
        method: 'POST',
        body: JSON.stringify({
          key: this.key,
          ...(fixed ? { mesa: fixed } : { mesaNumero: numero }),
          lines: toLines(lines),
          ...(discountCode ? { discountCode } : {}),
        }),
      });
      if (!fixed)
        try {
          this.storage?.setItem(this.mesaKey, numero);
        } catch {
          /* sin almacenamiento */
        }
      this.key = null;
      this.lastBody = null;
      this.remember(r);
      return true;
    } catch (e) {
      this.error.set((e as Error).message);
      return false;
    } finally {
      this.sending.set(false);
    }
  }

  /** Cerrar el aviso de un pedido que ya terminó (aprobado, rechazado o vencido). */
  dismiss() {
    this.stop();
    this.request.set(null);
    try {
      this.storage?.removeItem(this.storageKey);
    } catch {
      /* sin almacenamiento */
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private remember(r: QrRequest) {
    this.request.set(r);
    try {
      this.storage?.setItem(this.storageKey, r.id);
    } catch {
      /* sin almacenamiento: se ve mientras la página siga abierta */
    }
    this.poll();
  }

  private poll() {
    this.stop();
    if (this.request()?.status !== 'PENDIENTE') return;
    this.timer = setInterval(() => void this.refresh(this.request()!.id), 5_000);
  }

  private async refresh(id: string) {
    try {
      const r = await call<QrRequest>(this.fetchFn, `${this.base}/pedidos/${id}`);
      const changed = r.status !== this.request()?.status;
      this.request.set(r);
      if (changed || !this.timer) this.poll();
    } catch {
      // Sin red: se sigue mostrando lo último que se supo y se reintenta en el siguiente ciclo.
    }
  }
}
