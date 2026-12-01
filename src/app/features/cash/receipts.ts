import type { Order, ShiftReport } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import type { PrintLine } from '../../core/print/print';

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export function orderTitle(o: Pick<Order, 'type' | 'tables' | 'customerName' | 'number'>) {
  if (o.type === 'MESA') return o.tables.map((t) => t.label).join(' + ') || `#${o.number}`;
  if (o.type === 'DOMICILIO') return `Domicilio${o.customerName ? ' · ' + o.customerName : ''}`;
  return `Llevar${o.customerName ? ' · ' + o.customerName : ''}`;
}

/** Precuenta: lo que se lleva a la mesa antes de cobrar (no es factura). */
export function precuentaLines(
  o: Order,
  restaurant: string,
  tip: { enabled: boolean; bp: number },
  inc: { enabled: boolean; bp: number },
): PrintLine[] {
  const out: PrintLine[] = [
    { text: restaurant, bold: true, center: true },
    { text: 'PRECUENTA · no es factura', center: true },
    'hr',
    { text: `${orderTitle(o)} · Pedido #${o.number}` },
    { text: `Atiende: ${o.waiter.name}` },
    { text: when(new Date().toISOString()) },
    'hr',
  ];
  for (const l of o.lines.filter((x) => x.status !== 'ANULADO')) {
    out.push({ text: `${l.qty}× ${l.productName}`, value: formatCop(l.lineTotalCop) });
    for (const m of l.modifiers)
      out.push({ text: `   + ${(m.qty ?? 1) > 1 ? `${m.qty}× ` : ''}${m.name}` });
  }
  out.push('hr', { text: 'Subtotal', value: formatCop(o.totalCop) });
  if (o.discountCop) out.push({ text: 'Descuento', value: `−${formatCop(o.discountCop)}` });
  if (o.deliveryFeeCop) out.push({ text: 'Domicilio', value: formatCop(o.deliveryFeeCop) });
  const total = o.totalCop - o.discountCop + o.deliveryFeeCop;
  out.push({ text: 'TOTAL', value: formatCop(total), bold: true });
  if (o.paidCop) out.push({ text: 'Pagado', value: formatCop(o.paidCop) });
  if (inc.enabled && inc.bp > 0) {
    const tax = Math.round((total * inc.bp) / (10_000 + inc.bp));
    out.push({ text: `Incluye impoconsumo ${inc.bp / 100} %`, value: formatCop(tax) });
  }
  if (tip.enabled && tip.bp > 0) {
    const t = Math.round((total * tip.bp) / 10_000 / 100) * 100;
    out.push(
      'hr',
      { text: `Propina sugerida (${tip.bp / 100} %)`, value: formatCop(t) },
      { text: 'La propina es voluntaria.', center: true },
    );
  }
  out.push('hr', { text: '¡Gracias por su visita!', center: true });
  return out;
}

/** Informe X (turno abierto) o Z (cerrado). */
export function reportLines(r: ShiftReport, restaurant: string): PrintLine[] {
  const s = r.shift;
  const out: PrintLine[] = [
    { text: restaurant, bold: true, center: true },
    { text: `INFORME ${r.kind} · Turno #${s.number}`, bold: true, center: true },
    'hr',
    { text: `Abrió: ${s.openedBy}`, value: when(s.openedAt) },
  ];
  if (s.closedAt) out.push({ text: `Cerró: ${s.closedBy ?? ''}`, value: when(s.closedAt) });
  if (s.approvedBy) out.push({ text: `Aprobó: ${s.approvedBy}` });
  out.push('hr', { text: 'Ventas por medio de pago', bold: true });
  for (const m of r.byMethod)
    out.push({ text: `${m.method} (${m.count})`, value: formatCop(m.amountCop) });
  out.push(
    'hr',
    { text: 'Ventas', value: formatCop(r.salesCop), bold: true },
    { text: 'Pedidos cobrados', value: String(r.ordersClosed) },
    { text: 'Descuentos', value: formatCop(r.discountsCop) },
    { text: 'Domicilios cobrados', value: formatCop(r.deliveryFeesCop) },
    { text: 'Propinas', value: formatCop(r.tipsCop) },
    { text: 'Comisiones de medios', value: formatCop(r.feesCop) },
  );
  if (r.incCop) out.push({ text: 'Impoconsumo incluido', value: formatCop(r.incCop) });
  out.push(
    { text: 'Pagos anulados', value: String(r.voidedPayments) },
    'hr',
    { text: 'Efectivo', bold: true },
    { text: 'Base', value: formatCop(r.openingFloatCop) },
    { text: 'Entradas', value: formatCop(r.movementsInCop) },
    { text: 'Salidas', value: `−${formatCop(r.movementsOutCop)}` },
    { text: 'Esperado en caja', value: formatCop(r.expectedCashCop), bold: true },
  );
  if (r.countedCashCop !== null) {
    out.push(
      { text: 'Contado', value: formatCop(r.countedCashCop) },
      {
        text: 'Diferencia',
        value: `${(r.differenceCop ?? 0) > 0 ? '+' : ''}${formatCop(r.differenceCop ?? 0)}`,
        bold: true,
      },
    );
  }
  if (s.closeNotes) out.push({ text: `Nota del cierre: ${s.closeNotes}` });
  if (s.approvalNotes) out.push({ text: `Nota de aprobación: ${s.approvalNotes}` });
  out.push('hr', { text: when(new Date().toISOString()), center: true });
  return out;
}

/**
 * Formato de contingencia (sin sistema o sin luz): la carta con precios y espacio para anotar
 * cantidades, mesa y hora. Después se carga en Caja → «Comanda de papel» con el número de la hoja.
 */
export function contingencyLines(
  restaurant: string,
  categories: {
    name: string;
    products: { name: string; variants: { name: string; priceCop: number }[] }[];
  }[],
): PrintLine[] {
  const out: PrintLine[] = [
    { text: restaurant, bold: true, center: true },
    { text: 'COMANDA DE PAPEL', bold: true, center: true },
    'hr',
    { text: 'Hoja N.º ______   Mesa ______' },
    { text: 'Hora ______   Mesero ____________' },
    'hr',
  ];
  for (const c of categories) {
    out.push({ text: c.name.toUpperCase(), bold: true });
    for (const p of c.products)
      for (const v of p.variants)
        out.push({
          text: `___ ${p.name}${v.name === 'Único' ? '' : ' · ' + v.name}`,
          value: formatCop(v.priceCop),
        });
  }
  out.push('hr', { text: 'TOTAL $ ____________', bold: true }, { text: 'Pagó con ____________' });
  return out;
}
