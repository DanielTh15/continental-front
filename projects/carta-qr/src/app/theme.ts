import {
  CARTA_COLOR_IDS,
  CARTA_DEFAULT,
  CARTA_FONDO_IDS,
  CARTA_TOKEN_KEYS,
  type CartaColor,
  type CartaFondo,
  cartaCssVar,
  cartaPalette,
  isDarkFondo,
} from '../../../../src/shared/theme/carta-presets';

export interface CartaTheme {
  fondo: CartaFondo;
  color: CartaColor;
}

/** Aplica una variante: solo cambia las variables --carta-* (el diseño es el mismo). */
export function applyCartaTheme(root: HTMLElement, theme: CartaTheme): void {
  const palette = cartaPalette(theme.fondo, theme.color);
  for (const key of CARTA_TOKEN_KEYS) root.style.setProperty(cartaCssVar(key), palette[key]);
  root.style.colorScheme = isDarkFondo(theme.fondo) ? 'dark' : 'light';
}

/**
 * Vista previa de las variantes por la dirección (?fondo=oscura&color=verde), mientras llega el
 * editor de Apariencia que las guardará por restaurante. null si la dirección no pide ninguna.
 */
export function themeFromQuery(search: string): CartaTheme | null {
  const q = new URLSearchParams(search);
  if (!q.has('fondo') && !q.has('color')) return null;
  const fondo = q.get('fondo') as CartaFondo;
  const color = q.get('color') as CartaColor;
  return {
    fondo: CARTA_FONDO_IDS.includes(fondo) ? fondo : CARTA_DEFAULT.fondo,
    color: CARTA_COLOR_IDS.includes(color) ? color : CARTA_DEFAULT.color,
  };
}
