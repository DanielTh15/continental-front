import type { CartaProduct, ImageUrls, PublicCarta } from './types';

/** "/c/demo" → "demo". La carta vive en /c/<código del restaurante> (el QR de la mesa llevará ahí). */
export function codeFromPath(pathname: string): string | null {
  const m = /^\/c\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i.exec(pathname);
  return m ? m[1]!.toLowerCase() : null;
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
    res = await fetchFn(`/api/public/carta/${encodeURIComponent(code)}`, {
      headers: { accept: 'application/json' },
    });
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
 * La foto grande de la portada: la que el restaurante eligió y, si no hay, la de un plato con foto
 * (primero los que tienen descripción, que suelen ser los de la casa). null si no hay ninguna.
 */
export function coverPhoto(
  carta: PublicCarta,
): { photo: ImageUrls; product: CartaProduct | null } | null {
  if (carta.restaurant.cover) return { photo: carta.restaurant.cover, product: null };
  const withPhoto = carta.categories
    .flatMap((c) => c.products)
    .filter((p): p is CartaProduct & { photo: ImageUrls } => !!p.photo && !p.isSoldOut);
  const best = withPhoto.find((p) => p.description) ?? withPhoto[0];
  return best ? { photo: best.photo, product: best } : null;
}

/** Precio que se muestra en la tarjeta: el de la variante más barata, y si varía, "desde". */
export function priceFrom(product: CartaProduct): { cop: number; varies: boolean } {
  const prices = product.variants.map((v) => v.priceCop);
  const cop = Math.min(...prices);
  return { cop, varies: prices.some((p) => p !== cop) };
}
