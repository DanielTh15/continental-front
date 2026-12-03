/** Lo que responde GET /api/public/carta/:codigo (pos-api src/modules/public-menu). */
export interface ImageUrls {
  small: string;
  large: string;
}

export interface CartaVariant {
  id: string;
  name: string;
  /** Ya con la promoción aplicada. */
  priceCop: number;
  /** Precio sin la promoción (para tacharlo), o null. */
  regularPriceCop?: number | null;
}

/** Promoción del plato: 2x1, descuento o combo. Los códigos de descuento no le aplican. */
export interface CartaPromo {
  kind: 'DOS_X_UNO' | 'DESCUENTO' | 'COMBO';
  percent: number | null;
}

export interface CartaProduct {
  id: string;
  name: string;
  description: string | null;
  photo: ImageUrls | null;
  isSoldOut: boolean;
  promo?: CartaPromo | null;
  variants: CartaVariant[];
  modifierGroupIds: string[];
}

export interface CartaCategory {
  id: string;
  name: string;
  color: string;
  products: CartaProduct[];
}

export interface CartaModifier {
  id: string;
  name: string;
  priceDeltaCop: number;
}

export interface CartaModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  modifiers: CartaModifier[];
}

export interface PublicCarta {
  version: string;
  restaurant: { code: string; name: string; logo: ImageUrls | null; cover: ImageUrls | null };
  /** Apariencia elegida en Administración: fondo y color (id de la lista o #rrggbb propio). */
  theme: { fondo: string; color: string };
  /** Platos destacados para el carrusel de la portada, en su orden (solo los disponibles). */
  featured: string[];
  /** Lo más pedido en los últimos 30 días (ids, de más a menos pedido). */
  popular?: string[];
  categories: CartaCategory[];
  modifierGroups: CartaModifierGroup[];
}
