/**
 * Temas predefinidos. Junto con src/styles/tokens.css, es el ÚNICO lugar con colores literales
 * (el lint de colores lo permite). Cada tema trae su versión clara y oscura, y una prueba verifica
 * que todos los pares cumplan contraste WCAG AA.
 */

export const TOKEN_KEYS = [
  'primary',
  'onPrimary',
  'secondary',
  'onSecondary',
  'accent',
  'onAccent',
  'background',
  'surface',
  'surfaceMuted',
  'text',
  'textMuted',
  'line',
  'success',
  'onSuccess',
  'warning',
  'onWarning',
  'danger',
  'onDanger',
] as const;
export type TokenKey = (typeof TOKEN_KEYS)[number];
export type Palette = Record<TokenKey, string>;

export const PRESET_IDS = [
  'indigo',
  'brasa',
  'bosque',
  'oceano',
  'grafito',
  'alto-contraste',
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export interface Preset {
  id: PresetId;
  name: string;
  description: string;
  light: Palette;
  dark: Palette;
}

const status = {
  light: {
    success: '#15803d',
    onSuccess: '#ffffff',
    warning: '#b45309',
    onWarning: '#ffffff',
    danger: '#b91c1c',
    onDanger: '#ffffff',
  },
  dark: {
    success: '#4ade80',
    onSuccess: '#0b1020',
    warning: '#fbbf24',
    onWarning: '#0b1020',
    danger: '#fca5a5',
    onDanger: '#0b1020',
  },
};

export const PRESETS: Record<PresetId, Preset> = {
  indigo: {
    id: 'indigo',
    name: 'Índigo',
    description: 'El tema por defecto: sereno y legible.',
    light: {
      primary: '#4f46e5',
      onPrimary: '#ffffff',
      secondary: '#0f766e',
      onSecondary: '#ffffff',
      accent: '#c2410c',
      onAccent: '#ffffff',
      background: '#f8fafc',
      surface: '#ffffff',
      surfaceMuted: '#f1f5f9',
      text: '#0f172a',
      textMuted: '#475569',
      line: '#cbd5e1',
      ...status.light,
    },
    dark: {
      primary: '#a5b4fc',
      onPrimary: '#0b1020',
      secondary: '#5eead4',
      onSecondary: '#0b1020',
      accent: '#fdba74',
      onAccent: '#0b1020',
      background: '#0b1020',
      surface: '#121a2e',
      surfaceMuted: '#1b2540',
      text: '#e2e8f0',
      textMuted: '#a3b1c6',
      line: '#334155',
      ...status.dark,
    },
  },
  brasa: {
    id: 'brasa',
    name: 'Brasa',
    description: 'Cálido, de parrilla: naranjas y rojos.',
    light: {
      primary: '#c2410c',
      onPrimary: '#ffffff',
      secondary: '#9f1239',
      onSecondary: '#ffffff',
      accent: '#92400e',
      onAccent: '#ffffff',
      background: '#fffaf5',
      surface: '#ffffff',
      surfaceMuted: '#fdf0e4',
      text: '#1c1310',
      textMuted: '#57534e',
      line: '#e7d6c8',
      ...status.light,
    },
    dark: {
      primary: '#fdba74',
      onPrimary: '#1c1310',
      secondary: '#fda4af',
      onSecondary: '#1c1310',
      accent: '#fde68a',
      onAccent: '#1c1310',
      background: '#17110d',
      surface: '#221a15',
      surfaceMuted: '#2e241d',
      text: '#f5ede6',
      textMuted: '#c9b8aa',
      line: '#4a3b31',
      ...status.dark,
      onSuccess: '#1c1310',
      onWarning: '#1c1310',
      onDanger: '#1c1310',
    },
  },
  bosque: {
    id: 'bosque',
    name: 'Bosque',
    description: 'Verdes naturales, tranquilo.',
    light: {
      primary: '#166534',
      onPrimary: '#ffffff',
      secondary: '#0f766e',
      onSecondary: '#ffffff',
      accent: '#92400e',
      onAccent: '#ffffff',
      background: '#f6faf7',
      surface: '#ffffff',
      surfaceMuted: '#ebf4ee',
      text: '#0f1f17',
      textMuted: '#4b5d53',
      line: '#cfe0d5',
      ...status.light,
    },
    dark: {
      primary: '#86efac',
      onPrimary: '#07140d',
      secondary: '#5eead4',
      onSecondary: '#07140d',
      accent: '#fde68a',
      onAccent: '#07140d',
      background: '#0a140f',
      surface: '#112019',
      surfaceMuted: '#1a2d23',
      text: '#e3f1e8',
      textMuted: '#a7c1b1',
      line: '#2f4a3b',
      ...status.dark,
      onSuccess: '#07140d',
      onWarning: '#07140d',
      onDanger: '#07140d',
    },
  },
  oceano: {
    id: 'oceano',
    name: 'Océano',
    description: 'Azules frescos y limpios.',
    light: {
      primary: '#1d4ed8',
      onPrimary: '#ffffff',
      secondary: '#0e7490',
      onSecondary: '#ffffff',
      accent: '#6d28d9',
      onAccent: '#ffffff',
      background: '#f5f9ff',
      surface: '#ffffff',
      surfaceMuted: '#e8f0fd',
      text: '#0b1a33',
      textMuted: '#475569',
      line: '#c9d6ea',
      ...status.light,
    },
    dark: {
      primary: '#93c5fd',
      onPrimary: '#08111f',
      secondary: '#67e8f9',
      onSecondary: '#08111f',
      accent: '#c4b5fd',
      onAccent: '#08111f',
      background: '#08111f',
      surface: '#0f1b2f',
      surfaceMuted: '#18273f',
      text: '#e2e8f0',
      textMuted: '#a3b1c6',
      line: '#334155',
      ...status.dark,
      onSuccess: '#08111f',
      onWarning: '#08111f',
      onDanger: '#08111f',
    },
  },
  grafito: {
    id: 'grafito',
    name: 'Grafito',
    description: 'Neutro y sobrio, en grises.',
    light: {
      primary: '#334155',
      onPrimary: '#ffffff',
      secondary: '#0f766e',
      onSecondary: '#ffffff',
      accent: '#b45309',
      onAccent: '#ffffff',
      background: '#f5f5f4',
      surface: '#ffffff',
      surfaceMuted: '#ececeb',
      text: '#18181b',
      textMuted: '#52525b',
      line: '#d4d4d8',
      ...status.light,
    },
    dark: {
      primary: '#e4e4e7',
      onPrimary: '#18181b',
      secondary: '#5eead4',
      onSecondary: '#18181b',
      accent: '#fdba74',
      onAccent: '#18181b',
      background: '#111113',
      surface: '#1b1b1f',
      surfaceMuted: '#26262b',
      text: '#f4f4f5',
      textMuted: '#a1a1aa',
      line: '#3f3f46',
      ...status.dark,
      onSuccess: '#18181b',
      onWarning: '#18181b',
      onDanger: '#18181b',
    },
  },
  'alto-contraste': {
    id: 'alto-contraste',
    name: 'Alto contraste',
    description: 'Máxima legibilidad: negro y blanco.',
    light: {
      primary: '#000000',
      onPrimary: '#ffffff',
      secondary: '#003c8f',
      onSecondary: '#ffffff',
      accent: '#6b00a3',
      onAccent: '#ffffff',
      background: '#ffffff',
      surface: '#ffffff',
      surfaceMuted: '#f0f0f0',
      text: '#000000',
      textMuted: '#262626',
      line: '#000000',
      success: '#006400',
      onSuccess: '#ffffff',
      warning: '#8a4b00',
      onWarning: '#ffffff',
      danger: '#a30000',
      onDanger: '#ffffff',
    },
    dark: {
      primary: '#ffff00',
      onPrimary: '#000000',
      secondary: '#00ffff',
      onSecondary: '#000000',
      accent: '#ff8cff',
      onAccent: '#000000',
      background: '#000000',
      surface: '#000000',
      surfaceMuted: '#141414',
      text: '#ffffff',
      textMuted: '#e5e5e5',
      line: '#ffffff',
      success: '#7cfc00',
      onSuccess: '#000000',
      warning: '#ffd700',
      onWarning: '#000000',
      danger: '#ff6b6b',
      onDanger: '#000000',
    },
  },
};

/** Nombre de la variable CSS de un token: textMuted → --pos-text-muted. */
export function cssVar(key: TokenKey): string {
  return `--pos-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** Variables CSS de una paleta, listas para aplicar en <html>. */
export function paletteVars(p: Palette): Record<string, string> {
  return Object.fromEntries(TOKEN_KEYS.map((k) => [cssVar(k), p[k]]));
}

export function isPresetId(v: unknown): v is PresetId {
  return typeof v === 'string' && (PRESET_IDS as readonly string[]).includes(v);
}
