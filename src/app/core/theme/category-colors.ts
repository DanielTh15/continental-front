/**
 * Colores que el administrador puede dar a una categoría de la carta (un DATO del restaurante, no un
 * estilo de la interfaz). Solo marcan la categoría con un punto o una franja al lado de su nombre:
 * el texto nunca va encima de estos colores, así que no dependen del tema ni del contraste.
 * Incluye los 11 que trae la carta del Excel.
 */
export const CATEGORY_COLORS: readonly { value: string; label: string }[] = [
  { value: '#ef4444', label: 'Rojo' },
  { value: '#b91c1c', label: 'Rojo oscuro' },
  { value: '#f97316', label: 'Naranja' },
  { value: '#f59e0b', label: 'Ámbar' },
  { value: '#eab308', label: 'Amarillo' },
  { value: '#22c55e', label: 'Verde' },
  { value: '#16a34a', label: 'Verde oscuro' },
  { value: '#0ea5e9', label: 'Celeste' },
  { value: '#2563eb', label: 'Azul' },
  { value: '#a855f7', label: 'Morado' },
  { value: '#db2777', label: 'Fucsia' },
  { value: '#78350f', label: 'Café' },
  { value: '#64748b', label: 'Gris' },
];

export const DEFAULT_CATEGORY_COLOR = '#64748b';

export function categoryColorLabel(value: string): string {
  return CATEGORY_COLORS.find((c) => c.value === value.toLowerCase())?.label ?? 'Color propio';
}
