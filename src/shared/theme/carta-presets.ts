/**
 * Temas de la carta pública (la que ve el cliente). Son aparte de los del personal
 * (src/app/core/theme/presets.ts): la carta vende, el POS trabaja.
 *
 * La API dice qué tema usa cada restaurante (`theme.preset`, ver pos-api governance.ts).
 * projects/carta-qr/src/tokens.css lleva los mismos valores como variables CSS (así la carta no
 * espera a JavaScript para tener color); una prueba verifica que ambos coincidan y que todos los
 * pares cumplan contraste WCAG AA.
 */

export const CARTA_TOKEN_KEYS = [
  'primary',
  'onPrimary',
  'tag',
  'onTag',
  'accent',
  'onAccent',
  'background',
  'surface',
  'surfaceMuted',
  'text',
  'textMuted',
  'line',
  /** Velo oscuro detrás de las hojas (detalle y pedido). */
  'scrim',
] as const;
export type CartaTokenKey = (typeof CARTA_TOKEN_KEYS)[number];
export type CartaPalette = Record<CartaTokenKey, string>;

export const CARTA_PRESET_IDS = ['aji'] as const;
export type CartaPresetId = (typeof CARTA_PRESET_IDS)[number];

export interface CartaPreset {
  id: CartaPresetId;
  name: string;
  light: CartaPalette;
  dark: CartaPalette;
}

export const CARTA_PRESETS: Record<CartaPresetId, CartaPreset> = {
  aji: {
    id: 'aji',
    name: 'Ají',
    // Rojo ají y mostaza, sobre blanco cálido: lo que se ve en un puesto de comida rápida.
    light: {
      primary: '#cc3a1e',
      onPrimary: '#ffffff',
      tag: '#f2b705',
      onTag: '#3b1410',
      accent: '#ff8a70',
      onAccent: '#3b1410',
      background: '#fff8f5',
      surface: '#ffffff',
      surfaceMuted: '#fce6df',
      text: '#3b1410',
      textMuted: '#7a4a42',
      line: '#efd3ca',
      scrim: '#3b1410',
    },
    dark: {
      primary: '#ff8a70',
      onPrimary: '#2a0f0c',
      tag: '#ffc93c',
      onTag: '#2a0f0c',
      accent: '#ff8a70',
      onAccent: '#2a0f0c',
      background: '#1e0d0b',
      surface: '#2b1512',
      surfaceMuted: '#3a1d19',
      text: '#f8e6e1',
      textMuted: '#c9a49c',
      line: '#4a2621',
      scrim: '#000000',
    },
  },
};

/** primary → --carta-primary, onPrimary → --carta-on-primary. */
export function cartaCssVar(key: CartaTokenKey): string {
  return `--carta-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Pares que la carta usa (4,5 texto; 3 elementos gráficos). */
export const CARTA_CONTRAST_PAIRS: {
  label: string;
  fg: CartaTokenKey;
  bg: CartaTokenKey;
  min: number;
}[] = [
  { label: 'Texto sobre el fondo', fg: 'text', bg: 'background', min: 4.5 },
  { label: 'Texto sobre las tarjetas', fg: 'text', bg: 'surface', min: 4.5 },
  { label: 'Texto sobre zonas suaves', fg: 'text', bg: 'surfaceMuted', min: 4.5 },
  { label: 'Texto secundario sobre las tarjetas', fg: 'textMuted', bg: 'surface', min: 4.5 },
  { label: 'Texto secundario sobre el fondo', fg: 'textMuted', bg: 'background', min: 4.5 },
  { label: 'Texto secundario sobre zonas suaves', fg: 'textMuted', bg: 'surfaceMuted', min: 4.5 },
  { label: 'Texto de los botones principales', fg: 'onPrimary', bg: 'primary', min: 4.5 },
  { label: 'Rojo como texto sobre las tarjetas', fg: 'primary', bg: 'surface', min: 4.5 },
  { label: 'Rojo como texto sobre el fondo', fg: 'primary', bg: 'background', min: 4.5 },
  { label: 'Precio sobre la etiqueta mostaza', fg: 'onTag', bg: 'tag', min: 4.5 },
  { label: 'Texto sobre el coral', fg: 'onAccent', bg: 'accent', min: 4.5 },
  { label: 'Bordes de los controles sobre las tarjetas', fg: 'textMuted', bg: 'surface', min: 3 },
];
