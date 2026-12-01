import { contrastRatio } from './contrast';
import type { Palette } from './presets';

/**
 * Tema a partir de un color base propio. Se trabaja en OKLCH (luz, croma, tono) para que al
 * aclarar u oscurecer el color no cambie de tono: el dorado sigue siendo dorado.
 * Con la base se generan el color principal, el acento y el texto encima de ellos, en claro y en
 * oscuro, y se corrigen solos hasta cumplir el contraste AA sobre el fondo y las tarjetas.
 */
export const HEX = /^#[0-9a-f]{6}$/i;

type Oklch = { l: number; c: number; h: number };

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): Oklch {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => toLinear(x / 255)) as [
    number,
    number,
    number,
  ];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

function rgbOf({ l: L, c, h }: Oklch): [number, number, number] {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -0.0001 && v <= 1.0001);

/** OKLCH a hexadecimal; si el color no cabe en la pantalla, baja el croma hasta que quepa. */
export function oklchToHex(color: Oklch): string {
  let c = color.c;
  let rgb = rgbOf(color);
  while (!inGamut(rgb) && c > 0) {
    c = Math.max(0, c - 0.005);
    rgb = rgbOf({ ...color, c });
  }
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round(Math.min(1, Math.max(0, fromLinear(v))) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

const WHITE = '#ffffff'; // color-lint-ignore: blanco para texto sobre el color propio
const INK = '#111111'; // color-lint-ignore: casi negro para texto sobre el color propio
/** Texto encima de un color: blanco o casi negro, el que más se lea. */
export const textOn = (bg: string) =>
  contrastRatio(WHITE, bg) >= contrastRatio(INK, bg) ? WHITE : INK;

/**
 * Mueve la luz del color (sin tocar el tono) hasta que se lea sobre `backgrounds` con `min`.
 * En oscuro aclara; en claro oscurece. Devuelve el primero que cumple.
 */
function settle(base: Oklch, dark: boolean, backgrounds: string[], min: number, withText: boolean) {
  const ok = (hex: string) =>
    backgrounds.every((bg) => contrastRatio(hex, bg) >= min) &&
    (!withText || contrastRatio(textOn(hex), hex) >= 4.5);
  for (let i = 0; i <= 100; i++) {
    const l = dark ? base.l + i * 0.01 : base.l - i * 0.01;
    if (l < 0 || l > 1) break;
    const hex = oklchToHex({ ...base, l });
    if (ok(hex)) return hex;
  }
  return dark ? '#ffffff' : '#000000'; // color-lint-ignore: último recurso si ningún tono cumple
}

export interface CustomTheme {
  palette: Palette;
  /** true si hubo que aclarar u oscurecer el color para que se lea. */
  corrected: boolean;
}

/** Aplica el color base a un tema: principal, acento y su texto, con contraste AA asegurado. */
export function customPalette(base: string, theme: Palette, dark: boolean): CustomTheme {
  const color = hexToOklch(base.toLowerCase());
  const surfaces = [theme.surface, theme.background];
  const primary = settle(color, dark, surfaces, 4.5, true);
  // El acento: mismo tono, un poco más suave; basta 3:1 como elemento de interfaz.
  const accentBase = { ...color, c: color.c * 0.7, h: (color.h + 25) % 360 };
  const accent = settle(accentBase, dark, surfaces, 3, true);
  return {
    palette: {
      ...theme,
      primary,
      onPrimary: textOn(primary),
      accent,
      onAccent: textOn(accent),
    },
    corrected: primary !== base.toLowerCase(),
  };
}
