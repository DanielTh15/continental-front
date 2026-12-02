import type { Ingredient, PaymentMethod, WaiterBootstrap } from '../../../core/api/types';
import { EXPENSE_CATEGORIES } from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import type { Sheet } from '../../../core/print/sheet';

/*
 * Formatos en papel del modo contingencia. Se imprimen ANTES de que haga falta (y se guardan en la
 * caja) para llenarlos a mano el día que la app no esté. Después se digitan tal cual en
 * Administración → Modo contingencia.
 */

export type FormKind = 'pedidos' | 'carta' | 'inventario' | 'ingresos-egresos' | 'cierre';

export const FORMS: { kind: FormKind; title: string; text: string; icon: string }[] = [
  {
    kind: 'pedidos',
    title: 'Pedidos',
    text: 'Planilla del día: hoja, hora, mesa, platos, total y cómo pagó.',
    icon: '🧾',
  },
  {
    kind: 'carta',
    title: 'Carta con precios',
    text: 'Para cobrar bien sin la app y anotar cantidades por plato.',
    icon: '📋',
  },
  {
    kind: 'inventario',
    title: 'Inventario',
    text: 'Cada insumo con espacio para compras, mermas y conteo.',
    icon: '📦',
  },
  {
    kind: 'ingresos-egresos',
    title: 'Ingresos y egresos',
    text: 'Entradas de efectivo a la caja y gastos del día.',
    icon: '💵',
  },
  {
    kind: 'cierre',
    title: 'Cierre de caja',
    text: 'Base, conteo por billete y moneda, ventas por medio de pago.',
    icon: '🔒',
  },
];

/** Billetes y monedas de Colombia, de mayor a menor. */
export const DENOMINATIONS = [
  100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50,
];

const UNIT: Record<string, string> = { g: 'gramos', ml: 'ml', und: 'unidades' };

export interface FormData {
  boot: WaiterBootstrap | null;
  ingredients: Ingredient[];
  methods: PaymentMethod[];
}

export function buildSheet(kind: FormKind, d: FormData): Sheet {
  const methods = d.methods.filter((m) => m.isActive).map((m) => m.name);
  switch (kind) {
    case 'pedidos':
      return {
        title: 'Planilla de pedidos (contingencia)',
        subtitle: `Un renglón por pedido. Medios de pago: ${methods.join(', ') || 'Efectivo'}.`,
        fields: ['Fecha', 'Cajero', 'Hoja N.º'],
        tables: [
          {
            columns: [
              'Hoja',
              'Hora',
              'Mesa / Llevar',
              'Platos (cantidad × plato)',
              'Total',
              'Pagó con',
              'Propina',
            ],
            widths: [1, 1, 1.4, 5, 1.4, 1.4, 1.1],
            blankRows: 26,
          },
        ],
        footer: ['Total del día $', 'Firma'],
      };
    case 'carta': {
      const rows: string[][] = [];
      for (const c of d.boot?.menu.categories ?? [])
        for (const p of c.products)
          for (const v of p.variants)
            rows.push([
              c.name,
              v.name === 'Único' ? p.name : `${p.name} · ${v.name}`,
              formatCop(v.priceCop),
              '',
            ]);
      return {
        title: 'Carta con precios (contingencia)',
        subtitle: 'Precios vigentes al imprimir. Si cambian, imprime de nuevo.',
        fields: ['Impresa el', 'Hoja N.º'],
        tables: [
          {
            columns: ['Categoría', 'Plato', 'Precio', 'Vendidos (rayitas)'],
            widths: [1.6, 3.4, 1.2, 3],
            rows,
          },
        ],
      };
    }
    case 'inventario':
      return {
        title: 'Inventario (contingencia)',
        subtitle: 'Compras con su valor, lo que se dañó o perdió (merma) y el conteo al cerrar.',
        fields: ['Fecha', 'Responsable'],
        tables: [
          {
            columns: [
              'Insumo',
              'Unidad',
              'Compra (cant.)',
              'Valor compra',
              'Merma (cant.)',
              'Conteo final',
              'Nota',
            ],
            widths: [3, 1.3, 1.3, 1.4, 1.3, 1.3, 2.4],
            rows: d.ingredients
              .filter((i) => i.isActive)
              .map((i) => [i.name, UNIT[i.unit] ?? i.unit, '', '', '', '', '']),
            blankRows: 6,
          },
        ],
        footer: ['Firma'],
      };
    case 'ingresos-egresos':
      return {
        title: 'Ingresos y egresos (contingencia)',
        subtitle: `Gastos: ${EXPENSE_CATEGORIES.join(', ')}. Marca si salió de la caja o de otro lado.`,
        fields: ['Fecha', 'Responsable'],
        tables: [
          {
            heading: 'Entradas de efectivo a la caja (cambio, préstamo, otros)',
            columns: ['Hora', 'Valor', 'Motivo'],
            widths: [1, 1.5, 6],
            blankRows: 8,
          },
          {
            heading: 'Gastos (egresos)',
            columns: ['Hora', 'Categoría', 'En qué se gastó', 'Valor', '¿Caja u otro?'],
            widths: [1, 1.6, 4, 1.4, 1.4],
            blankRows: 16,
          },
        ],
        footer: ['Firma'],
      };
    case 'cierre':
      return {
        title: 'Cierre de caja (contingencia)',
        subtitle:
          'Cuenta el efectivo billete por billete. La diferencia la calcula la app al digitar.',
        fields: ['Fecha', 'Hora de apertura', 'Base inicial $', 'Hora de cierre', 'Cajero'],
        tables: [
          {
            heading: 'Conteo del efectivo',
            columns: ['Billete / moneda', 'Cantidad', 'Total'],
            widths: [2, 1.5, 2],
            rows: DENOMINATIONS.map((v) => [formatCop(v), '', '']),
          },
          {
            heading: 'Ventas por medio de pago (de la planilla de pedidos)',
            columns: ['Medio de pago', 'N.º de pedidos', 'Valor'],
            widths: [2, 1.5, 2],
            rows: (methods.length ? methods : ['Efectivo']).map((m) => [m, '', '']),
          },
        ],
        footer: ['Total efectivo contado $', 'Firma cajero', 'Firma administrador'],
      };
  }
}

// ---- Horas de la jornada (Colombia, UTC−5 todo el año) -----------------------------------------

/** «2026-12-01» + «13:05» → ISO con la zona de Colombia. */
export const isoAt = (day: string, hhmm: string) => `${day}T${hhmm}:00-05:00`;

/** ISO → «13:05» en hora de Colombia. */
export function hhmmOf(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 5 * 3_600_000);
  return d.toISOString().slice(11, 16);
}

/** Día de Colombia de un instante (para validar que la hora sea de la jornada). */
export const dayOf = (iso: string) =>
  new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

/** «2026-12-01» → «lunes 1 de diciembre de 2026». */
export function longDay(day: string): string {
  return new Date(`${day}T12:00:00-05:00`).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}
