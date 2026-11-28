/** 299 puntos básicos → "2,99 %". */
export function formatBp(bp: number): string {
  return `${(bp / 100).toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;
}

/** "2,99", "2.99", "2,99 %" → 299. null si no es un porcentaje con hasta 2 decimales. */
export function parseBp(text: string): number | null {
  const clean = text.replace(/[%\s]/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
