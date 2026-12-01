import { TestBed } from '@angular/core/testing';
import { PRESETS } from './presets';
import { MODE_PREF_KEY, THEME_CACHE_KEY, type ThemeCache, ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('style');
    root.removeAttribute('data-theme');
  });

  function create() {
    const s = TestBed.inject(ThemeService);
    TestBed.tick();
    return s;
  }

  it('aplica el tema del restaurante como variables CSS en <html>', () => {
    const s = create();
    s.setTenantTheme({ preset: 'bosque', defaultMode: 'light' });
    TestBed.tick();
    expect(root.dataset['theme']).toBe('light');
    expect(root.style.getPropertyValue('--pos-primary')).toBe(PRESETS.bosque.light.primary);
    expect(root.style.getPropertyValue('--pos-text-muted')).toBe(PRESETS.bosque.light.textMuted);
  });

  it('la preferencia de este equipo gana sobre la del restaurante y se recuerda', () => {
    const s = create();
    s.setTenantTheme({ preset: 'oceano', defaultMode: 'light' });
    s.setDevicePreference('dark');
    TestBed.tick();
    expect(root.dataset['theme']).toBe('dark');
    expect(root.style.getPropertyValue('--pos-background')).toBe(PRESETS.oceano.dark.background);
    expect(localStorage.getItem(MODE_PREF_KEY)).toBe('dark');
    s.setDevicePreference(null);
    TestBed.tick();
    expect(root.dataset['theme']).toBe('light');
    expect(localStorage.getItem(MODE_PREF_KEY)).toBeNull();
  });

  it('guarda la caché que lee el script de index.html (claro y oscuro, sin parpadeo y sin red)', () => {
    const s = create();
    s.setTenantTheme({ preset: 'brasa', defaultMode: 'system' });
    TestBed.tick();
    const cache = JSON.parse(localStorage.getItem(THEME_CACHE_KEY)!) as ThemeCache;
    expect(cache.v).toBe(1);
    expect(cache.mode).toBe('system');
    expect(cache.light['--pos-primary']).toBe(PRESETS.brasa.light.primary);
    expect(cache.dark['--pos-primary']).toBe(PRESETS.brasa.dark.primary);
  });

  it('al recargar sin sesión arranca con el último tema guardado (no vuelve a Índigo)', () => {
    localStorage.setItem(
      THEME_CACHE_KEY,
      JSON.stringify({
        v: 1,
        preset: 'bosque',
        tenantMode: 'dark',
        mode: 'dark',
        light: {},
        dark: {},
      }),
    );
    const s = create();
    expect(s.preset()).toBe('bosque');
    expect(s.tenantMode()).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');
    expect(root.style.getPropertyValue('--pos-primary')).toBe(PRESETS.bosque.dark.primary);
  });

  it('con una caché dañada arranca con el tema por defecto, sin fallar', () => {
    localStorage.setItem(THEME_CACHE_KEY, '{roto');
    const s = create();
    expect(s.preset()).toBe('continental');
  });

  it('ignora temas o modos desconocidos que vengan de la API', () => {
    const s = create();
    s.setTenantTheme({ preset: 'arcoiris', defaultMode: 'noche' });
    TestBed.tick();
    expect(s.preset()).toBe('continental');
    expect(s.tenantMode()).toBe('light');
  });
});
