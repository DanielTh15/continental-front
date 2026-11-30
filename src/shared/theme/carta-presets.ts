/**
 * Tema de la carta pública ("Carta clara"), aparte de los temas del personal
 * (src/app/core/theme/presets.ts).
 *
 * El diseño es uno solo y la carta usa SOLO estos tokens: una variante es únicamente otro juego de
 * valores. El administrador elegirá un FONDO y un COLOR (botones y precios); `cartaPalette()` los
 * combina. projects/carta-qr/src/tokens.css lleva la combinación por defecto (Clara + Rojo tomate)
 * para pintar sin esperar a JavaScript; una prueba verifica que coincidan y que las 16
 * combinaciones cumplan contraste WCAG AA.
 */

export const CARTA_TOKEN_KEYS = [
  'background',
  'surface',
  'line',
  /** Borde de chips y buscador (el texto los identifica; no es el contorno de una casilla). */
  'control',
  'placeholder',
  'text',
  'textMuted',
  'noticeText',
  'primary',
  'onPrimary',
  /** Botones "+" y barra "Ver pedido": oscuros en fondos claros, claros en el fondo oscuro. */
  'ink',
  'onInk',
  /** Velo detrás de los paneles en pantalla grande. */
  'scrim',
] as const;
export type CartaTokenKey = (typeof CARTA_TOKEN_KEYS)[number];
export type CartaPalette = Record<CartaTokenKey, string>;

type Fondo = Omit<CartaPalette, 'primary' | 'onPrimary'> & { dark: boolean };

export const CARTA_FONDOS = {
  clara: {
    dark: false,
    background: '#ffffff',
    surface: '#f6f3f1',
    line: '#ece6e2',
    control: '#e2dad5',
    placeholder: '#efe9e5',
    text: '#1c1917',
    textMuted: '#6b625c',
    noticeText: '#3a322e',
    ink: '#1c1917',
    onInk: '#ffffff',
    scrim: '#1c1917',
  },
  gris: {
    dark: false,
    background: '#f4f4f5',
    surface: '#ffffff',
    line: '#e4e4e7',
    control: '#d4d4d8',
    placeholder: '#e9e9ec',
    text: '#18181b',
    textMuted: '#5f5f66',
    noticeText: '#3f3f46',
    ink: '#18181b',
    onInk: '#ffffff',
    scrim: '#18181b',
  },
  vainilla: {
    dark: false,
    background: '#fffcf2',
    surface: '#fbf4df',
    line: '#f0e6c8',
    control: '#e6d9b4',
    placeholder: '#f3ead2',
    text: '#1f1a12',
    textMuted: '#6a5f4b',
    noticeText: '#3d3424',
    ink: '#1f1a12',
    onInk: '#ffffff',
    scrim: '#1f1a12',
  },
  oscura: {
    dark: true,
    background: '#141211',
    surface: '#1f1c1a',
    line: '#2e2a27',
    control: '#3a3532',
    placeholder: '#2a2623',
    text: '#f5f1ee',
    textMuted: '#ada39c',
    noticeText: '#ddd5cf',
    ink: '#f5f1ee',
    onInk: '#141211',
    scrim: '#000000',
  },
} as const satisfies Record<string, Fondo>;
export type CartaFondo = keyof typeof CARTA_FONDOS;
export const CARTA_FONDO_IDS = Object.keys(CARTA_FONDOS) as CartaFondo[];

/** Color de botones y precios: versión para fondos claros (texto blanco) y para el oscuro. */
export const CARTA_COLORES = {
  tomate: { light: '#c4341a', dark: '#ff7a5c' },
  naranja: { light: '#c2410c', dark: '#fb923c' },
  verde: { light: '#15803d', dark: '#4ade80' },
  azul: { light: '#1d4ed8', dark: '#7aa2ff' },
} as const;
export type CartaColor = keyof typeof CARTA_COLORES;
export const CARTA_COLOR_IDS = Object.keys(CARTA_COLORES) as CartaColor[];

export const CARTA_DEFAULT = { fondo: 'clara', color: 'tomate' } as const;

export function cartaPalette(
  fondo: CartaFondo = CARTA_DEFAULT.fondo,
  color: CartaColor = CARTA_DEFAULT.color,
): CartaPalette {
  const { dark, ...base } = CARTA_FONDOS[fondo];
  const c = CARTA_COLORES[color];
  return {
    ...base,
    primary: dark ? c.dark : c.light,
    onPrimary: dark ? '#141211' : '#ffffff',
  };
}

export function isDarkFondo(fondo: CartaFondo): boolean {
  return CARTA_FONDOS[fondo].dark;
}

/** primary → --carta-primary, onPrimary → --carta-on-primary. */
export function cartaCssVar(key: CartaTokenKey): string {
  return `--carta-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Pares que la carta usa (4,5 texto; 3 bordes y gráficos que identifican un control). */
export const CARTA_CONTRAST_PAIRS: {
  label: string;
  fg: CartaTokenKey;
  bg: CartaTokenKey;
  min: number;
}[] = [
  { label: 'Texto sobre el fondo', fg: 'text', bg: 'background', min: 4.5 },
  { label: 'Texto sobre las tarjetas', fg: 'text', bg: 'surface', min: 4.5 },
  { label: 'Texto secundario sobre el fondo', fg: 'textMuted', bg: 'background', min: 4.5 },
  { label: 'Texto secundario sobre las tarjetas', fg: 'textMuted', bg: 'surface', min: 4.5 },
  { label: 'Texto del aviso', fg: 'noticeText', bg: 'surface', min: 4.5 },
  { label: 'Precio sobre el fondo', fg: 'primary', bg: 'background', min: 4.5 },
  { label: 'Precio sobre las tarjetas', fg: 'primary', bg: 'surface', min: 4.5 },
  { label: 'Texto de los botones principales', fg: 'onPrimary', bg: 'primary', min: 4.5 },
  { label: 'Botón "+" y barra del pedido', fg: 'onInk', bg: 'ink', min: 4.5 },
  { label: 'Botón "+" sobre las tarjetas', fg: 'ink', bg: 'surface', min: 3 },
  { label: 'Contorno de las casillas', fg: 'textMuted', bg: 'surface', min: 3 },
  { label: 'Ícono de cámara del placeholder', fg: 'textMuted', bg: 'placeholder', min: 3 },
];
