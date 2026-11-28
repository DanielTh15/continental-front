import type { Palette, TokenKey } from './presets';

/** Contraste WCAG 2.x entre dos colores hexadecimales (#rrggbb). 1 a 21. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new RangeError(`Color inválido: ${hex}`);
  const n = parseInt(m[1]!, 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

export interface ContrastPair {
  label: string;
  fg: TokenKey;
  bg: TokenKey;
  /** 4,5 para texto normal; 3 para bordes y elementos de interfaz. */
  min: number;
}

/** Pares que la interfaz realmente usa. Ninguno puede quedar por debajo de su mínimo AA. */
export const CONTRAST_PAIRS: ContrastPair[] = [
  { label: 'Texto sobre el fondo', fg: 'text', bg: 'background', min: 4.5 },
  { label: 'Texto sobre las tarjetas', fg: 'text', bg: 'surface', min: 4.5 },
  { label: 'Texto sobre zonas suaves', fg: 'text', bg: 'surfaceMuted', min: 4.5 },
  { label: 'Texto secundario sobre las tarjetas', fg: 'textMuted', bg: 'surface', min: 4.5 },
  { label: 'Texto secundario sobre el fondo', fg: 'textMuted', bg: 'background', min: 4.5 },
  { label: 'Texto de los botones principales', fg: 'onPrimary', bg: 'primary', min: 4.5 },
  { label: 'Color principal como texto', fg: 'primary', bg: 'surface', min: 4.5 },
  { label: 'Texto sobre el color secundario', fg: 'onSecondary', bg: 'secondary', min: 4.5 },
  { label: 'Texto sobre el acento', fg: 'onAccent', bg: 'accent', min: 4.5 },
  { label: 'Acento sobre las tarjetas', fg: 'accent', bg: 'surface', min: 3 },
  { label: 'Texto sobre "éxito"', fg: 'onSuccess', bg: 'success', min: 4.5 },
  { label: 'Texto sobre "advertencia"', fg: 'onWarning', bg: 'warning', min: 4.5 },
  { label: 'Texto sobre "error"', fg: 'onDanger', bg: 'danger', min: 4.5 },
  { label: '"Éxito" sobre las tarjetas', fg: 'success', bg: 'surface', min: 3 },
  { label: '"Advertencia" sobre las tarjetas', fg: 'warning', bg: 'surface', min: 3 },
  { label: '"Error" sobre las tarjetas', fg: 'danger', bg: 'surface', min: 3 },
];

export interface ContrastIssue extends ContrastPair {
  ratio: number;
}

export function contrastIssues(p: Palette): ContrastIssue[] {
  return CONTRAST_PAIRS.map((pair) => ({
    ...pair,
    ratio: contrastRatio(p[pair.fg], p[pair.bg]),
  })).filter((r) => r.ratio < r.min);
}
