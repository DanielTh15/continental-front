import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Service, signal } from '@angular/core';
import { customPalette, HEX } from './custom-color';
import { isPresetId, paletteVars, type Palette, PRESETS, type PresetId } from './presets';

export type ThemeMode = 'light' | 'dark' | 'system';

/** Lo que guarda el navegador para pintar el tema ANTES de que cargue Angular (script en index.html). */
export const THEME_CACHE_KEY = 'pos:theme';
/** Preferencia de modo de ESTE equipo (cada dispositivo decide si quiere claro u oscuro). */
export const MODE_PREF_KEY = 'pos:mode';

export interface ThemeCache {
  v: 1;
  /** Tema y modo del restaurante: con ellos arranca el servicio antes de tener sesión. */
  preset?: PresetId;
  tenantMode?: ThemeMode;
  /** Color base propio del restaurante (#rrggbb), si tiene. */
  customColor?: string | null;
  /** Modo efectivo antes de resolver "según el dispositivo". */
  mode: ThemeMode;
  light: Record<string, string>;
  dark: Record<string, string>;
}

const isMode = (v: unknown): v is ThemeMode => v === 'light' || v === 'dark' || v === 'system';

/** El último tema guardado en este equipo (para no volver al tema de fábrica al recargar sin sesión). */
function readCachedTheme(): {
  preset: PresetId;
  tenantMode: ThemeMode;
  customColor: string | null;
} {
  try {
    const c = JSON.parse(
      localStorage.getItem(THEME_CACHE_KEY) ?? 'null',
    ) as Partial<ThemeCache> | null;
    return {
      preset: isPresetId(c?.preset) ? c.preset : 'continental',
      tenantMode: isMode(c?.tenantMode) ? c.tenantMode : 'light',
      customColor:
        typeof c?.customColor === 'string' && HEX.test(c.customColor) ? c.customColor : null,
    };
  } catch {
    return { preset: 'continental', tenantMode: 'light', customColor: null };
  }
}

/**
 * Tema del restaurante (preset + modo por defecto) y preferencia de este equipo.
 * Aplica los colores como variables CSS en <html>; ningún componente lleva colores fijos.
 */
@Service()
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly media =
    this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;

  private readonly cached = readCachedTheme();
  /** Arranca con el último tema guardado: el mismo que ya pintó el script de index.html. */
  readonly preset = signal<PresetId>(this.cached.preset);
  /** Modo por defecto del restaurante. */
  readonly tenantMode = signal<ThemeMode>(this.cached.tenantMode);
  /** Color base propio del restaurante (null = los colores del tema). */
  readonly customColor = signal<string | null>(this.cached.customColor);
  /** Preferencia de este equipo (null = la del restaurante). */
  readonly devicePreference = signal<ThemeMode | null>(this.readPreference());
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly mode = computed<ThemeMode>(() => this.devicePreference() ?? this.tenantMode());
  readonly resolved = computed<'light' | 'dark'>(() => {
    const m = this.mode();
    if (m !== 'system') return m;
    return this.systemDark() ? 'dark' : 'light';
  });
  readonly palette = computed<Palette>(() => this.paletteFor(this.resolved()));

  /** La paleta del tema en un modo, con el color propio aplicado si lo hay. */
  private paletteFor(mode: 'light' | 'dark'): Palette {
    const base = PRESETS[this.preset()][mode];
    const custom = this.customColor();
    return custom ? customPalette(custom, base, mode === 'dark').palette : base;
  }

  constructor() {
    this.media?.addEventListener?.('change', (e) => this.systemDark.set(e.matches));
    effect(() => this.apply());
  }

  /** Tema que llega de la API (perfil o Administración → Apariencia). */
  setTenantTheme(
    theme: { preset: string; defaultMode: string; customColor?: string | null } | null | undefined,
  ) {
    if (!theme) return;
    this.customColor.set(
      typeof theme.customColor === 'string' && HEX.test(theme.customColor)
        ? theme.customColor
        : null,
    );
    if (isPresetId(theme.preset)) this.preset.set(theme.preset);
    if (
      theme.defaultMode === 'light' ||
      theme.defaultMode === 'dark' ||
      theme.defaultMode === 'system'
    ) {
      this.tenantMode.set(theme.defaultMode);
    }
  }

  setDevicePreference(mode: ThemeMode | null) {
    this.devicePreference.set(mode);
    try {
      if (mode) localStorage.setItem(MODE_PREF_KEY, mode);
      else localStorage.removeItem(MODE_PREF_KEY);
    } catch {
      // Navegación privada sin almacenamiento: el modo vale solo en esta pestaña.
    }
  }

  private readPreference(): ThemeMode | null {
    try {
      const v = localStorage.getItem(MODE_PREF_KEY);
      return v === 'light' || v === 'dark' || v === 'system' ? v : null;
    } catch {
      return null;
    }
  }

  private apply() {
    const root = this.doc.documentElement;
    const vars = paletteVars(this.palette());
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.dataset['theme'] = this.resolved();
    root.style.colorScheme = this.resolved();
    const cache: ThemeCache = {
      v: 1,
      preset: this.preset(),
      tenantMode: this.tenantMode(),
      customColor: this.customColor(),
      mode: this.mode(),
      light: paletteVars(this.paletteFor('light')),
      dark: paletteVars(this.paletteFor('dark')),
    };
    try {
      localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Sin almacenamiento: el siguiente arranque usa el tema por defecto hasta cargar el perfil.
    }
  }
}
