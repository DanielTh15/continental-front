import type { CartaProduct, PublicCarta } from './types';

/** "/c/demo" → "demo". La carta vive en /c/<código del restaurante> (el QR de la mesa llevará ahí). */
export function codeFromPath(pathname: string): string | null {
  const m = /^\/c\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i.exec(pathname);
  return m ? m[1]!.toLowerCase() : null;
}

/**
 * El código de la carta: el de /c/<código> o, en la raíz del sitio (www.dominio.com), el de la carta
 * principal del restaurante (GET /api/public/principal). Sin ninguno → null.
 */
export async function resolveCode(
  pathname: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const fromPath = codeFromPath(pathname);
  if (fromPath || (pathname !== '/' && pathname !== '')) return fromPath;
  try {
    const res = await fetchFn('/api/public/principal', { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const body = (await res.json()) as { code?: unknown };
    return typeof body.code === 'string' ? codeFromPath(`/c/${body.code}`) : null;
  } catch {
    return null;
  }
}

export type CartaResult =
  { ok: true; carta: PublicCarta } | { ok: false; kind: 'not-found' | 'network'; message: string };

/** Pide la carta pública. El navegador revalida con el ETag de la API (304 si no cambió). */
export async function fetchCarta(
  code: string,
  fetchFn: typeof fetch = fetch,
): Promise<CartaResult> {
  let res: Response;
  try {
    // La primera vez, la petición que ya empezó index.html (antes de que cargara Angular).
    const early = (globalThis as { __carta?: Promise<Response> }).__carta;
    delete (globalThis as { __carta?: Promise<Response> }).__carta;
    res = await (early ??
      fetchFn(`/api/public/carta/${encodeURIComponent(code)}`, {
        headers: { accept: 'application/json' },
      }));
  } catch {
    return {
      ok: false,
      kind: 'network',
      message: 'No pudimos cargar la carta. Revisa la conexión a internet e inténtalo de nuevo.',
    };
  }
  if (res.ok) return { ok: true, carta: (await res.json()) as PublicCarta };
  if (res.status === 404) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return {
      ok: false,
      kind: 'not-found',
      message:
        body?.message ??
        'No encontramos esta carta. Revisa la dirección o pídela en el restaurante.',
    };
  }
  return {
    ok: false,
    kind: 'network',
    message: 'La carta no está disponible en este momento. Inténtalo de nuevo en unos minutos.',
  };
}

/**
 * El plato destacado ("El favorito de la casa"): uno con foto y descripción, si no uno con foto,
 * si no uno con descripción; nunca uno agotado. La API aún no tiene un campo para elegirlo.
 */
export function featuredProduct(carta: PublicCarta): CartaProduct | null {
  const all = carta.categories.flatMap((c) => c.products).filter((p) => !p.isSoldOut);
  return (
    all.find((p) => p.photo && p.description) ??
    all.find((p) => p.photo) ??
    all.find((p) => p.description) ??
    all[0] ??
    null
  );
}

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Los platos de la portada: los destacados por el administrador, en su orden (la API ya quita los
 * agotados); si no eligió ninguno, uno solo según la regla de `featuredProduct`.
 */
export function featuredList(carta: PublicCarta): CartaProduct[] {
  const byId = new Map(carta.categories.flatMap((c) => c.products).map((p) => [p.id, p]));
  const chosen = (carta.featured ?? [])
    .map((id) => byId.get(id))
    .filter((p): p is CartaProduct => !!p && !p.isSoldOut);
  if (chosen.length) return chosen;
  const fallback = featuredProduct(carta);
  return fallback ? [fallback] : [];
}

/** Una diapositiva de la portada: el plato y su etiqueta (recomendado o de lo más pedido). */
export interface Slide {
  product: CartaProduct;
  label: string;
}

export const LABEL_CASA = 'EL FAVORITO DE LA CASA';
export const LABEL_POPULAR = 'LO MÁS PEDIDO';

/**
 * Las diapositivas de la portada: primero los recomendados de la casa, luego lo más pedido (sin
 * repetir), hasta 8. Sin ninguno de los dos, un plato elegido por la regla de `featuredProduct`.
 */
export function slideList(carta: PublicCarta): Slide[] {
  const byId = new Map(carta.categories.flatMap((c) => c.products).map((p) => [p.id, p]));
  const out: Slide[] = [];
  const seen = new Set<string>();
  const push = (id: string, label: string) => {
    const p = byId.get(id);
    if (!p || p.isSoldOut || seen.has(id)) return;
    seen.add(id);
    out.push({ product: p, label });
  };
  for (const id of carta.featured ?? []) push(id, LABEL_CASA);
  for (const id of carta.popular ?? []) push(id, LABEL_POPULAR);
  if (!out.length) {
    const p = featuredProduct(carta);
    if (p) out.push({ product: p, label: LABEL_CASA });
  }
  return out.slice(0, 8);
}

/** El buscador: por nombre, descripción o categoría, sin importar tildes ni mayúsculas. */
export function matches(product: CartaProduct, category: string, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  return [product.name, product.description ?? '', category].some((t) => normalize(t).includes(q));
}

/** Precio que se muestra en la tarjeta: el de la variante más barata, y si varía, "desde". */
export function priceFrom(product: CartaProduct): {
  cop: number;
  varies: boolean;
  regular: number | null;
} {
  const prices = product.variants.map((v) => v.priceCop);
  const cop = Math.min(...prices);
  const regular = product.variants.find((v) => v.priceCop === cop)?.regularPriceCop ?? null;
  return { cop, varies: prices.some((p) => p !== cop), regular };
}

/** Etiqueta corta de la promoción: «2x1», «-20 %» o «Combo». */
export function promoLabel(product: CartaProduct): string | null {
  const p = product.promo;
  if (!p) return null;
  return p.kind === 'DOS_X_UNO' ? '2x1' : p.kind === 'COMBO' ? 'Combo' : `-${p.percent} %`;
}

/** «Adicionales» o «Adiciones»: el grupo que la carta muestra al final con sus precios. */
export function isAddonGroup(name: string): boolean {
  return /^adicion/.test(normalize(name));
}

/**
 * «Iniciar sesión» de la carta: la app del personal en el mismo sitio (/login). En desarrollo la
 * carta corre en el puerto 4201 y el personal en el 4200.
 */
export function staffLoginUrl(loc?: Pick<Location, 'protocol' | 'hostname' | 'port'>): string {
  return loc?.port === '4201' ? `${loc.protocol}//${loc.hostname}:4200/login` : '/login';
}
