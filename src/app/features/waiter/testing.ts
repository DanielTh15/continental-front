import type { WaiterBootstrap, WaiterProduct } from '../../core/api/types';

/** Datos de prueba del mesero (carta y salón). */
export const product = (over: Partial<WaiterProduct>): WaiterProduct => ({
  id: 'p1',
  name: 'SENCILLO',
  description: null,
  isSoldOut: false,
  variants: [{ id: 'v1', name: 'Único', priceCop: 3700 }],
  modifierGroupIds: [],
  ...over,
});

export const BOOT: WaiterBootstrap = {
  version: 'c7-t1',
  tenant: { name: 'FAST FOOD DEMO' },
  theme: { preset: 'indigo', defaultMode: 'system', customColor: null, version: 1 },
  menu: {
    categories: [
      {
        id: 'c1',
        name: 'PERROS',
        color: '#ef4444', // color-lint-ignore: dato de prueba (color de categoría)
        products: [
          product({}),
          product({
            id: 'p2',
            name: 'SUIZO',
            isSoldOut: true,
            variants: [{ id: 'v2', name: 'Único', priceCop: 8500 }],
          }),
        ],
      },
      {
        id: 'c2',
        name: 'JUGOS',
        color: '#22c55e', // color-lint-ignore: dato de prueba (color de categoría)
        products: [
          product({
            id: 'p3',
            name: 'JUGO DE MORA',
            variants: [
              { id: 'v3', name: 'En agua', priceCop: 5000 },
              { id: 'v4', name: 'En leche', priceCop: 6000 },
            ],
          }),
        ],
      },
    ],
    modifierGroups: [],
  },
  zones: [
    {
      id: 'z1',
      name: 'Salón',
      tables: [
        { id: 't1', label: 'Mesa 1', seats: 2 },
        { id: 't7', label: 'Mesa 7', seats: 4 },
      ],
    },
    { id: 'z2', name: 'Terraza', tables: [{ id: 't9', label: 'Mesa 9', seats: 4 }] },
  ],
  frequentProductIds: [],
};
