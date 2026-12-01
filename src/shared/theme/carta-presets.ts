/**
 * Tema de la carta pública ("Carta clara"), aparte de los temas del personal
 * (src/app/core/theme/presets.ts).
 *
 * El diseño es uno solo y la carta usa SOLO estos tokens: una variante es únicamente otro juego de
 * valores. El administrador elegirá un FONDO y un COLOR (botones y precios); `cartaPalette()` los
 * combina. projects/carta-qr/src/tokens.css lleva la combinación por defecto (Carbón + Naranja, de la
 * paleta de la marca) para pintar sin esperar a JavaScript; una prueba verifica que coincidan y que
 * todas las combinaciones cumplan contraste WCAG AA.
 */

// ---- Color: contraste WCAG y mezclas en sRGB (sin dependencias) -------------------------------

export const HEX_RE = /^#[0-9a-f]{6}$/i;

function rgb(hex: string): [number, number, number] {
  if (!HEX_RE.test(hex)) throw new RangeError(`Color inválido: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function luminance(hex: string): number {
  const ch = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Contraste WCAG 2.x entre dos colores #rrggbb (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Mezcla `hex` con `toward` en la proporción `t` (0 = igual, 1 = `toward`). */
export function mix(hex: string, toward: string, t: number): string {
  const a = rgb(hex);
  const b = rgb(toward);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

/**
 * El color más parecido a `hex` (mezclándolo poco a poco con `toward`) que cumple `ok`; null si ni
 * el extremo lo cumple. Sirve para "corregir automáticamente" un color sin cambiar su tono.
 */
export function nearest(hex: string, toward: string, ok: (c: string) => boolean): string | null {
  for (let i = 0; i <= 100; i++) {
    const c = mix(hex, toward, i / 100);
    if (ok(c)) return c;
  }
  return null;
}

// ---- Tokens ------------------------------------------------------------------------------------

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
  carbon: {
    dark: true,
    background: '#121116',
    surface: '#1c1b22',
    line: '#2c2a33',
    control: '#46424f',
    placeholder: '#25232c',
    text: '#f5f3f8',
    textMuted: '#b4afbe',
    noticeText: '#dcd8e2',
    ink: '#ff8a00',
    onInk: '#17130f',
    scrim: '#000000',
  },
  arena: {
    dark: false,
    background: '#efe8dd',
    surface: '#f9f5ef',
    line: '#e2d8c9',
    control: '#d3c7b5',
    placeholder: '#e8dfd1',
    text: '#211c29',
    textMuted: '#5f5668',
    noticeText: '#3a3342',
    ink: '#211c29',
    onInk: '#ffffff',
    scrim: '#211c29',
  },
  negra: {
    dark: true,
    background: '#0b0a08',
    surface: '#171511',
    line: '#2b271f',
    control: '#4a4334',
    placeholder: '#221f19',
    text: '#f7f2e8',
    textMuted: '#bdb3a0',
    noticeText: '#e3dacb',
    ink: '#e0a850',
    onInk: '#0b0a08',
    scrim: '#000000',
  },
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
  coral: { light: '#b8302a', dark: '#ff8f86' },
  dorado: { light: '#8a5d14', dark: '#e0a850' },
  tomate: { light: '#bd3018', dark: '#ff7a5c' },
  naranja: { light: '#b23c0a', dark: '#ff8a00' },
  verde: { light: '#137538', dark: '#4ade80' },
  azul: { light: '#1d4ed8', dark: '#7aa2ff' },
} as const;
export type CartaColor = keyof typeof CARTA_COLORES;
export const CARTA_COLOR_IDS = Object.keys(CARTA_COLORES) as CartaColor[];

export const CARTA_DEFAULT = { fondo: 'carbon', color: 'naranja' } as const;

/** Texto sobre el color de los botones: blanco en fondos claros, el fondo oscuro en el oscuro. */
const ON_PRIMARY = { light: '#ffffff', dark: CARTA_FONDOS.oscura.background };

export const isCartaColorId = (c: string): c is CartaColor =>
  (CARTA_COLOR_IDS as string[]).includes(c);
export const isCartaFondo = (f: string): f is CartaFondo =>
  (CARTA_FONDO_IDS as string[]).includes(f);

/**
 * Por qué un color propio no sirve en ese fondo (null si cumple AA). Igual que la API: texto blanco
 * de los botones encima, y precios sobre el fondo y las tarjetas si el fondo es claro.
 */
export function customColorProblem(hex: string, fondo: CartaFondo): string | null {
  if (contrastRatio(ON_PRIMARY.light, hex) < 4.5)
    return 'El texto blanco de los botones no se lee sobre ese color: elige uno más oscuro.';
  const f = CARTA_FONDOS[fondo];
  if (f.dark) return null;
  if (contrastRatio(hex, f.background) < 4.5 || contrastRatio(hex, f.surface) < 4.5)
    return 'Los precios no se leen sobre el fondo con ese color: elige uno más oscuro.';
  return null;
}

/** "Corregir automáticamente": el color más parecido, del mismo tono, que cumple AA en ese fondo. */
export function fixCustomColor(hex: string, fondo: CartaFondo): string {
  return nearest(hex.toLowerCase(), '#000000', (c) => !customColorProblem(c, fondo)) ?? '#000000';
}

/**
 * La versión de un color propio para el fondo oscuro: el mismo tono, aclarado hasta que se lea
 * sobre el fondo y las tarjetas oscuras y lleve texto oscuro encima (AA).
 */
export function darkVersion(hex: string): string {
  const { background, surface } = CARTA_FONDOS.oscura;
  return (
    nearest(
      hex.toLowerCase(),
      '#ffffff',
      (c) =>
        contrastRatio(c, background) >= 4.5 &&
        contrastRatio(c, surface) >= 4.5 &&
        contrastRatio(ON_PRIMARY.dark, c) >= 4.5,
    ) ?? '#ffffff'
  );
}

/**
 * Los tokens de una variante. `color` es un id de la lista o un color propio (#rrggbb); uno que no
 * se reconoce cae en el de por defecto.
 */
export function cartaPalette(
  fondo: CartaFondo = CARTA_DEFAULT.fondo,
  color: string = CARTA_DEFAULT.color,
): CartaPalette {
  const { dark, ...base } = CARTA_FONDOS[fondo];
  let primary: string;
  if (HEX_RE.test(color)) primary = dark ? darkVersion(color) : color.toLowerCase();
  else {
    const c = CARTA_COLORES[isCartaColorId(color) ? color : CARTA_DEFAULT.color];
    primary = dark ? c.dark : c.light;
  }
  return { ...base, primary, onPrimary: dark ? ON_PRIMARY.dark : ON_PRIMARY.light };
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

/** Las variables CSS de una paleta ({ '--carta-primary': '#c4341a', ... }). */
export function cartaVars(p: CartaPalette): Record<string, string> {
  return Object.fromEntries(CARTA_TOKEN_KEYS.map((k) => [cartaCssVar(k), p[k]]));
}
