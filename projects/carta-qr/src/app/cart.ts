import { computed, effect, signal, type Signal, untracked } from '@angular/core';
import type { CartaModifier, CartaProduct, CartaVariant, PublicCarta } from './types';

/** Lo que el cliente eligió. Se guarda solo esto: los precios salen siempre de la carta vigente. */
export interface CartItem {
  productId: string;
  variantId: string;
  modifierIds: string[];
  qty: number;
  /** Nota para la cocina ("sin cebolla"). Dos platos iguales con notas distintas van aparte. */
  note: string;
}

export interface CartLine extends CartItem {
  key: string;
  product: CartaProduct;
  variant: CartaVariant;
  modifiers: CartaModifier[];
  unitCop: number;
  totalCop: number;
  /** En promoción (2x1, descuento, combo o en «Promociones»): sin código de descuento. */
  promo: boolean;
}

/** Código de descuento que el cliente aplicó (el servidor lo vuelve a revisar al enviar). */
export interface AppliedCode {
  code: string;
  percent: number;
}

/** Lo que descuenta el código: solo sobre los platos normales (sin promoción). */
export function codeDiscountCop(lines: readonly CartLine[], code: AppliedCode | null): number {
  if (!code) return 0;
  const base = lines.filter((l) => !l.promo).reduce((s, l) => s + l.totalCop, 0);
  return Math.min(base, Math.round((base * code.percent) / 100));
}

export const MAX_QTY = 20;
export const MAX_NOTE = 140;

export function lineKey(
  item: Pick<CartItem, 'productId' | 'variantId' | 'modifierIds' | 'note'>,
): string {
  return [item.productId, item.variantId, ...[...item.modifierIds].sort(), item.note.trim()].join(
    '|',
  );
}

/** Índices de la carta para armar las líneas sin recorrerla cada vez. */
export function cartaIndex(carta: PublicCarta) {
  const products = new Map<string, CartaProduct>();
  const promoIds = new Set<string>();
  for (const c of carta.categories)
    for (const p of c.products) {
      products.set(p.id, p);
      if (p.promo || /^promo/i.test(c.name.trim())) promoIds.add(p.id);
    }
  const modifiers = new Map<string, CartaModifier>();
  for (const g of carta.modifierGroups) for (const m of g.modifiers) modifiers.set(m.id, m);
  return { products, modifiers, promoIds };
}

/**
 * Convierte lo guardado en líneas con precio. Lo que ya no existe o se agotó (la carta cambió
 * desde la última visita) se descarta en silencio.
 */
export function cartLines(items: readonly CartItem[], carta: PublicCarta): CartLine[] {
  const { products, modifiers, promoIds } = cartaIndex(carta);
  const lines: CartLine[] = [];
  for (const item of items) {
    const product = products.get(item.productId);
    const variant = product?.variants.find((v) => v.id === item.variantId);
    if (!product || !variant || product.isSoldOut) continue;
    const mods = item.modifierIds.map((id) => modifiers.get(id));
    if (mods.some((m) => !m)) continue;
    const chosen = mods as CartaModifier[];
    const unitCop = variant.priceCop + chosen.reduce((s, m) => s + m.priceDeltaCop, 0);
    const qty = Math.min(Math.max(1, Math.trunc(item.qty)), MAX_QTY);
    lines.push({
      ...item,
      qty,
      key: lineKey(item),
      product,
      variant,
      modifiers: chosen,
      unitCop,
      totalCop: unitCop * qty,
      promo: promoIds.has(product.id),
    });
  }
  return lines;
}

/** Suma un plato al pedido: si ya hay uno igual (mismo tamaño y adicionales), sube su cantidad. */
export function addItem(items: readonly CartItem[], item: CartItem): CartItem[] {
  const key = lineKey(item);
  const found = items.find((i) => lineKey(i) === key);
  if (!found)
    return [
      ...items,
      {
        ...item,
        modifierIds: [...item.modifierIds].sort(),
        note: item.note.trim().slice(0, MAX_NOTE),
      },
    ];
  return items.map((i) => (i === found ? { ...i, qty: Math.min(i.qty + item.qty, MAX_QTY) } : i));
}

/** Cambia la cantidad de una línea; en 0 la quita. */
export function setQty(items: readonly CartItem[], key: string, qty: number): CartItem[] {
  if (qty <= 0) return items.filter((i) => lineKey(i) !== key);
  return items.map((i) => (lineKey(i) === key ? { ...i, qty: Math.min(qty, MAX_QTY) } : i));
}

const STORAGE_VERSION = 1;

function isItem(x: unknown): x is CartItem {
  const i = x as CartItem;
  if (typeof i === 'object' && i !== null && i.note === undefined) i.note = '';
  return (
    typeof i === 'object' &&
    i !== null &&
    typeof i.productId === 'string' &&
    typeof i.variantId === 'string' &&
    Array.isArray(i.modifierIds) &&
    i.modifierIds.every((m) => typeof m === 'string') &&
    typeof i.note === 'string' &&
    Number.isInteger(i.qty) &&
    i.qty > 0
  );
}

export function readStoredCart(storage: Storage | undefined, code: string): CartItem[] {
  try {
    const raw = storage?.getItem(`carta:${code}:pedido`);
    if (!raw) return [];
    const data = JSON.parse(raw) as { v?: number; items?: unknown };
    if (data.v !== STORAGE_VERSION || !Array.isArray(data.items)) return [];
    return data.items.filter(isItem);
  } catch {
    return [];
  }
}

/**
 * El pedido del cliente en ESTE teléfono, por restaurante. Vive en localStorage: sobrevive a
 * recargar la página, no sale del teléfono y no se envía a ningún lado (todavía).
 */
export class CartStore {
  private readonly items = signal<CartItem[]>([]);
  readonly lines: Signal<CartLine[]>;
  readonly count = computed(() => this.lines().reduce((s, l) => s + l.qty, 0));
  readonly totalCop = computed(() => this.lines().reduce((s, l) => s + l.totalCop, 0));
  /** Código de descuento aplicado en este teléfono (no se guarda: se escribe al pedir). */
  readonly code = signal<AppliedCode | null>(null);
  readonly discountCop = computed(() => codeDiscountCop(this.lines(), this.code()));
  /** Hay platos a los que el código sí les aplica. */
  readonly codeApplies = computed(() => this.lines().some((l) => !l.promo));

  constructor(
    carta: Signal<PublicCarta | null>,
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {
    this.lines = computed(() => {
      const c = carta();
      return c ? cartLines(this.items(), c) : [];
    });
    // Al llegar la carta: recupera lo que este teléfono tenía guardado para ese restaurante.
    const loadedFor = signal<string | null>(null);
    effect(() => {
      const code = carta()?.restaurant.code ?? null;
      if (!code || untracked(loadedFor) === code) return;
      this.items.set(readStoredCart(this.storage, code));
      loadedFor.set(code);
    });
    // Cada cambio se guarda; solo lo que sigue siendo válido en la carta vigente.
    effect(() => {
      const code = loadedFor();
      if (!code) return;
      const items = this.lines().map(({ productId, variantId, modifierIds, qty, note }) => ({
        productId,
        variantId,
        modifierIds,
        qty,
        note,
      }));
      try {
        this.storage?.setItem(
          `carta:${code}:pedido`,
          JSON.stringify({ v: STORAGE_VERSION, items }),
        );
      } catch {
        // Navegación privada o almacenamiento lleno: el pedido sigue en memoria.
      }
    });
  }

  add(item: CartItem) {
    this.items.update((items) => addItem(items, item));
  }

  setQty(key: string, qty: number) {
    this.items.update((items) => setQty(items, key, qty));
  }

  clear() {
    this.items.set([]);
    this.code.set(null);
  }
}

/**
 * El "+" de una tarjeta agrega directo solo si no hay nada que elegir: un único tamaño y ningún
 * adicional obligatorio. Si no, devuelve null y la carta abre el detalle.
 */
export function quickItem(
  product: CartaProduct,
  groups: ReadonlyMap<string, { minSelect: number }>,
): CartItem | null {
  if (product.isSoldOut || product.variants.length !== 1) return null;
  if (product.modifierGroupIds.some((id) => (groups.get(id)?.minSelect ?? 0) > 0)) return null;
  return {
    productId: product.id,
    variantId: product.variants[0]!.id,
    modifierIds: [],
    qty: 1,
    note: '',
  };
}
