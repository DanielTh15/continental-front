import { signal } from '@angular/core';
import type { CartLine } from './cart';
import { formatCop } from './money';
import type { DeliveryInfo } from './delivery-info';
import { newKey, type QrRequest, toLines } from './qr-order';

export type Pago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';

/**
 * Domicilios por link (experimental). El restaurante manda el link por WhatsApp; el cliente arma
 * su pedido, llena sus datos y lo envía: queda en la caja «por confirmar» y se abre WhatsApp con
 * el mensaje ya escrito para el número del restaurante (sin la API de pago de WhatsApp).
 */

export const PAGOS: { value: Pago; label: string }[] = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'TRANSFERENCIA', label: 'Transferencia' },
  { value: 'TARJETA', label: 'Tarjeta (datáfono)' },
];

export interface DeliveryData {
  phone: string;
  address: string;
  zone: string | null;
  reference: string | null;
  payment: Pago;
  cashForCop: number | null;
}

/** El domicilio enviado (lo que va en el mensaje de WhatsApp). */
export interface DeliveryRequest extends QrRequest {
  customerName: string | null;
  delivery: DeliveryData;
  deliveryFeeCop: number;
  grandTotalCop: number;
  whatsapp: string | null;
}

/** Lo que el cliente escribe en el formulario (se recuerda en el teléfono para la próxima). */
export interface DeliveryForm {
  name: string;
  phone: string;
  address: string;
  zone: string;
  reference: string;
  payment: Pago | null;
  cashFor: string;
}

export const emptyForm = (): DeliveryForm => ({
  name: '',
  phone: '',
  address: '',
  zone: '',
  reference: '',
  payment: null,
  cashFor: '',
});

const key = (v: string) =>
  v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** El costo del domicilio según el barrio (los que no están en la lista pagan el general). */
export function feeFor(info: DeliveryInfo, zone: string): number {
  const z = zone.trim() ? info.zones.find((x) => key(x.name) === key(zone)) : undefined;
  return z ? z.feeCop : info.feeCop;
}

/** «$50.000» o «50000» → 50000 (null si no hay número). */
export function parsePesos(v: string): number | null {
  const n = Number(v.replace(/\D/g, ''));
  return v.trim() && Number.isFinite(n) && n > 0 ? n : null;
}

/** Qué falta en el formulario (en el orden en que se ve), o null si está completo. */
export function formProblem(f: DeliveryForm, info: DeliveryInfo, totalCop: number): string | null {
  if (f.name.trim().length < 2) return 'Escribe tu nombre.';
  if (!/^\+?\d{7,13}$/.test(f.phone.replace(/[\s().-]/g, '')))
    return 'Escribe un celular válido (ej. 300 123 4567).';
  if (f.address.trim().length < 5) return 'Escribe la dirección completa.';
  if (info.zones.length && !f.zone.trim()) return 'Elige o escribe tu barrio.';
  if (!f.payment) return 'Elige cómo vas a pagar.';
  if (f.payment === 'EFECTIVO' && f.cashFor.trim()) {
    const cash = parsePesos(f.cashFor);
    if (cash === null || cash < totalCop)
      return `El billete debe cubrir el total (${formatCop(totalCop)}).`;
  }
  return null;
}

/** El mensaje que el cliente manda por WhatsApp con todo el pedido. */
export function whatsappText(r: DeliveryRequest, restaurant: string): string {
  const d = r.delivery;
  const out: string[] = [
    `*Nuevo domicilio${r.ticket ? ` #${r.ticket}` : ''}* - ${restaurant}`,
    '',
    `*Cliente:* ${r.customerName ?? ''}`,
    `*Celular:* ${d.phone}`,
    `*Dirección:* ${d.address}`,
  ];
  if (d.zone) out.push(`*Barrio:* ${d.zone}`);
  if (d.reference) out.push(`*Indicaciones:* ${d.reference}`);
  out.push('', '*Pedido:*');
  for (const l of r.lines) {
    const extra = [
      l.variantName && !/^(únic[oa]|unic[oa]|normal|regular)$/i.test(l.variantName.trim())
        ? l.variantName
        : '',
      ...l.modifiers,
    ]
      .filter(Boolean)
      .join(', ');
    out.push(
      `${l.qty}x ${l.productName}${extra ? ` (${extra})` : ''} - ${formatCop(l.lineTotalCop)}`,
    );
    if (l.notes) out.push(`   Nota: ${l.notes}`);
  }
  out.push(
    '',
    `Productos: ${formatCop(r.totalCop)}`,
    ...(r.discount
      ? [`Código ${r.discount.code} (${r.discount.percent} %): -${formatCop(r.discount.amountCop)}`]
      : []),
    `Domicilio: ${formatCop(r.deliveryFeeCop)}`,
    `*Total: ${formatCop(r.grandTotalCop)}*`,
    '',
  );
  const pago = PAGOS.find((p) => p.value === d.payment)?.label ?? d.payment;
  out.push(
    d.payment === 'EFECTIVO' && d.cashForCop
      ? `*Pago:* Efectivo, pago con ${formatCop(d.cashForCop)} (cambio ${formatCop(d.cashForCop - r.grandTotalCop)})`
      : `*Pago:* ${pago}`,
  );
  return out.join('\n');
}

/** El enlace que abre WhatsApp con el mensaje ya escrito para el número del restaurante. */
export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

async function call<T>(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json' },
    });
  } catch {
    throw new Error(
      'No hay conexión. Revisa el internet e inténtalo de nuevo; tu pedido sigue aquí.',
    );
  }
  const body = (await res.json().catch(() => null)) as (T & { message?: unknown }) | null;
  if (!res.ok) {
    const m = body?.message;
    throw new Error(
      typeof m === 'string'
        ? m
        : Array.isArray(m) && typeof m[0] === 'string'
          ? m[0]
          : 'Algo salió mal. Inténtalo de nuevo o escríbenos por WhatsApp.',
    );
  }
  return body as T;
}

/** Estado del domicilio en la carta: ajustes del restaurante, formulario y envío. */
export class Delivery {
  readonly form = signal<DeliveryForm>(emptyForm());
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);
  /** El último domicilio enviado: se muestra el botón para abrir WhatsApp. */
  readonly sent = signal<DeliveryRequest | null>(null);
  private key: string | null = null;
  private lastBody: string | null = null;

  constructor(
    private readonly code: string,
    readonly info: DeliveryInfo,
    private readonly fetchFn: typeof fetch = (...a) => fetch(...a),
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {}

  private get base() {
    return `/api/public/carta/${encodeURIComponent(this.code)}`;
  }
  private get formKey() {
    return `carta:${this.code}:domicilio`;
  }

  /** Los datos del último domicilio (se recuerdan en el teléfono). */
  init() {
    try {
      const saved = this.storage?.getItem(this.formKey);
      if (saved)
        this.form.set({
          ...emptyForm(),
          ...(JSON.parse(saved) as Partial<DeliveryForm>),
          cashFor: '',
        });
    } catch {
      /* sin almacenamiento */
    }
  }

  feeFor(zone: string) {
    return feeFor(this.info, zone);
  }

  patch(p: Partial<DeliveryForm>) {
    this.form.update((f) => ({ ...f, ...p }));
    this.error.set(null);
  }

  /** Envía el domicilio. Devuelve el pedido guardado (para armar el mensaje) o null. */
  async send(
    lines: readonly CartLine[],
    totalCop: number,
    discountCode: string | null = null,
  ): Promise<DeliveryRequest | null> {
    const info = this.info;
    if (!lines.length || this.sending()) return null;
    const f = this.form();
    const problem = formProblem(f, info, totalCop + this.feeFor(f.zone));
    if (problem) {
      this.error.set(problem);
      return null;
    }
    this.sending.set(true);
    this.error.set(null);
    const payload = {
      customerName: f.name.trim(),
      phone: f.phone,
      address: f.address.trim(),
      zone: f.zone.trim() || null,
      reference: f.reference.trim() || null,
      payment: f.payment,
      cashForCop: f.payment === 'EFECTIVO' ? parsePesos(f.cashFor) : null,
      lines: toLines(lines),
      ...(discountCode ? { discountCode } : {}),
    };
    const body = JSON.stringify(payload);
    if (body !== this.lastBody) this.key = null;
    this.lastBody = body;
    this.key ??= newKey();
    try {
      const r = await call<DeliveryRequest>(this.fetchFn, `${this.base}/domicilios`, {
        method: 'POST',
        body: JSON.stringify({ key: this.key, ...payload }),
      });
      try {
        const { cashFor: _c, payment: _p, ...keep } = f;
        this.storage?.setItem(this.formKey, JSON.stringify(keep));
      } catch {
        /* sin almacenamiento */
      }
      this.key = null;
      this.lastBody = null;
      this.sent.set(r);
      return r;
    } catch (e) {
      this.error.set((e as Error).message);
      return null;
    } finally {
      this.sending.set(false);
    }
  }
}
