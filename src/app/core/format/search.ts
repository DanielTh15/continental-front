/** "Hamburguesa" y "hamburguésa" son lo mismo para buscar. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Todas las palabras de la búsqueda deben aparecer (como prefijo o dentro): "hamb esp". */
export function matchesProduct(
  p: { name: string; description: string | null },
  category: string,
  query: string,
): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const text = fold(`${p.name} ${p.description ?? ''} ${category}`);
  return words.every((w) => text.includes(w));
}
