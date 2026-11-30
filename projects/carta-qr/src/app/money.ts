const COP = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** $12.000: pesos enteros con punto de miles, como se escriben en una carta. */
export function formatCop(value: number): string {
  return `$${COP.format(value)}`;
}
