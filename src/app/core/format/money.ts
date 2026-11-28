const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** $ 12.500 (pesos enteros; nunca centavos). */
export function formatCop(value: number): string {
  return COP.format(value).replace(/ /g, ' ');
}

/**
 * Lee lo que escribe una persona como pesos enteros: "12500", "12.500", "$ 12.500" → 12500.
 * null si no es un número entero de pesos ("12,5", "abc", vacío).
 */
export function parseCop(text: string): number | null {
  const clean = text.replace(/[$\s]/g, '');
  if (!/^\d{1,3}(\.\d{3})+$|^\d+$/.test(clean)) return null;
  return Number(clean.replace(/\./g, ''));
}
