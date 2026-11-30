import { computed, signal } from '@angular/core';
import type { CartLine } from './cart';

/** Mesa del QR: «Mesa 4» y si el restaurante recibe pedidos desde la carta. */
export interface QrTable {
  label: string;
  ordering: boolean;
}

export type QrStatus = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'VENCIDO';

/** El pedido enviado, tal como lo ve el cliente. */
export interface QrRequest {
  id: string;
  status: QrStatus;
  table: string | null;
  totalCop: number;
  orderNumber: number | null;
  rejectReason: string | null;
  createdAt: string;
  expiresAt: string;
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
 * Pedir desde la mesa. El envío lleva una clave que se reutiliza en los reintentos (si la red se
 * cae justo después de llegar, no se duplica). El pedido enviado se recuerda en el teléfono y se
 * consulta hasta que el mesero lo apruebe o lo rechace.
 */
export class QrOrder {
  readonly table = signal<QrTable | null>(null);
  readonly request = signal<QrRequest | null>(null);
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  /** Se puede enviar desde aquí (hay mesa y el restaurante lo permite). */
  readonly canOrder = computed(() => !!this.table()?.ordering);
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

  /** La mesa del QR y, si había un pedido enviado desde este teléfono, cómo va. */
  async init() {
    if (this.mesa) {
      try {
        this.table.set(await call<QrTable>(this.fetchFn, `${this.base}/mesa/${this.mesa}`));
      } catch {
        this.table.set(null);
      }
    }
    let saved: string | null = null;
    try {
      saved = this.storage?.getItem(this.storageKey) ?? null;
    } catch {
      saved = null;
    }
    if (saved) await this.refresh(saved);
  }

  /** Envía el pedido. Devuelve true si llegó (el carrito se puede vaciar). */
  async send(lines: readonly CartLine[]): Promise<boolean> {
    if (!this.mesa || !lines.length || this.sending()) return false;
    this.sending.set(true);
    this.error.set(null);
    // Reintentar lo mismo usa la misma clave; si el carrito cambió, es otro pedido.
    const body = JSON.stringify(toLines(lines));
    if (body !== this.lastBody) this.key = null;
    this.lastBody = body;
    this.key ??= newKey();
    try {
      const r = await call<QrRequest>(this.fetchFn, `${this.base}/pedidos`, {
        method: 'POST',
        body: JSON.stringify({ key: this.key, mesa: this.mesa, lines: toLines(lines) }),
      });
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
