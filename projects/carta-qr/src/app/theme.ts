import {
  CARTA_DEFAULT,
  CARTA_TOKEN_KEYS,
  type CartaFondo,
  cartaCssVar,
  cartaPalette,
  cartaVars,
  HEX_RE,
  isCartaColorId,
  isCartaFondo,
  isDarkFondo,
} from '../../../../src/shared/theme/carta-presets';

export interface CartaTheme {
  fondo: CartaFondo;
  /** Id de la lista (coral, dorado, tomate, naranja, verde, azul) o un color propio #rrggbb. */
  color: string;
}

/** Lo que manda la API, validado: lo que no se reconoce cae en carbón + naranja. */
export function themeFrom(raw: { fondo?: string; color?: string } | null | undefined): CartaTheme {
  const fondo = raw?.fondo && isCartaFondo(raw.fondo) ? raw.fondo : CARTA_DEFAULT.fondo;
  const c = raw?.color ?? '';
  const color = isCartaColorId(c) || HEX_RE.test(c) ? c.toLowerCase() : CARTA_DEFAULT.color;
  return { fondo, color };
}

/** Aplica una variante: solo cambia las variables --carta-* (el diseño es el mismo). */
export function applyCartaTheme(root: HTMLElement, theme: CartaTheme): void {
  const palette = cartaPalette(theme.fondo, theme.color);
  for (const key of CARTA_TOKEN_KEYS) root.style.setProperty(cartaCssVar(key), palette[key]);
  root.style.colorScheme = isDarkFondo(theme.fondo) ? 'dark' : 'light';
  root.dataset['scheme'] = root.style.colorScheme;
}

/**
 * Guarda la apariencia de este restaurante en el teléfono: la próxima vez, el script de index.html
 * la pinta antes de que cargue la carta (sin destello).
 */
export function rememberCartaTheme(
  storage: Storage | undefined,
  code: string,
  theme: CartaTheme,
): void {
  try {
    storage?.setItem(
      `carta:${code}:tema`,
      JSON.stringify({
        v: 1,
        dark: isDarkFondo(theme.fondo),
        vars: cartaVars(cartaPalette(theme.fondo, theme.color)),
      }),
    );
  } catch {
    // Navegación privada o almacenamiento lleno: solo se pierde el "sin destello" de la próxima vez.
  }
}

/**
 * Vista previa por la dirección (?fondo=oscura&color=verde), SOLO en desarrollo (main.ts la ignora
 * en producción). null si la dirección no pide ninguna.
 */
export function themeFromQuery(search: string): CartaTheme | null {
  const q = new URLSearchParams(search);
  if (!q.has('fondo') && !q.has('color')) return null;
  return themeFrom({ fondo: q.get('fondo') ?? '', color: q.get('color') ?? '' });
}
