import type { CartaProduct, PublicCarta } from './types';

/** Una carta pequeña con lo que la carta real trae: variantes, adicionales, agotados y fotos. */
export const product = (
  over: Partial<CartaProduct> & { id: string; name: string },
): CartaProduct => ({
  description: null,
  photo: null,
  isSoldOut: false,
  variants: [{ id: `${over.id}-v`, name: 'Único', priceCop: 3700 }],
  modifierGroupIds: [],
  ...over,
});

export const photo = (key: string) => ({
  small: `/api/public/fotos/${key}-s.webp`,
  large: `/api/public/fotos/${key}-l.webp`,
});

export function fakeCarta(): PublicCarta {
  return {
    version: 'c1-t1-aji',
    restaurant: { code: 'demo', name: 'FAST FOOD DEMO', logo: null, cover: null },
    theme: { fondo: 'clara', color: 'tomate' },
    featured: [],
    categories: [
      {
        id: 'c-perros',
        name: 'PERROS',
        color: '#ef4444', // color-lint-ignore: dato de prueba
        products: [
          product({
            id: 'p-sencillo',
            name: 'SENCILLO',
            description: 'El clásico de la calle.',
            modifierGroupIds: ['g-adic'],
          }),
          product({ id: 'p-suizo', name: 'SUIZO', photo: photo('suizo') }),
          product({ id: 'p-agotado', name: 'GEMELO', isSoldOut: true, photo: photo('gemelo') }),
        ],
      },
      {
        id: 'c-burger',
        name: 'HAMBURGUESAS',
        color: '#f97316', // color-lint-ignore: dato de prueba
        products: [
          product({
            id: 'p-especial',
            name: 'ESPECIAL FAST FOOD',
            description: 'Doble carne y tocineta.',
            photo: photo('especial'),
            variants: [
              { id: 'v-sencilla', name: 'SENCILLA', priceCop: 10000 },
              { id: 'v-doble', name: 'DOBLE', priceCop: 14000 },
            ],
            modifierGroupIds: ['g-salsa', 'g-adic'],
          }),
        ],
      },
    ],
    modifierGroups: [
      {
        id: 'g-adic',
        name: 'ADICIONALES',
        minSelect: 0,
        maxSelect: 2,
        modifiers: [
          { id: 'm-queso', name: 'QUESO', priceDeltaCop: 1500 },
          { id: 'm-tocineta', name: 'TOCINETA', priceDeltaCop: 2000 },
          { id: 'm-huevo', name: 'HUEVO', priceDeltaCop: 1000 },
        ],
      },
      {
        id: 'g-salsa',
        name: 'SALSA',
        minSelect: 1,
        maxSelect: 1,
        modifiers: [
          { id: 'm-bbq', name: 'BBQ', priceDeltaCop: 0 },
          { id: 'm-rosada', name: 'ROSADA', priceDeltaCop: 0 },
        ],
      },
    ],
  };
}
