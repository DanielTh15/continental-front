import { contrastRatio } from '../../../../src/app/core/theme/contrast';
import {
  CARTA_COLOR_IDS,
  CARTA_CONTRAST_PAIRS,
  CARTA_FONDO_IDS,
  cartaCssVar,
  cartaPalette,
} from '../../../../src/shared/theme/carta-presets';
import { applyCartaTheme, rememberCartaTheme, themeFrom, themeFromQuery } from './theme';

describe('tema de la carta (WCAG AA)', () => {
  for (const fondo of CARTA_FONDO_IDS) {
    for (const color of CARTA_COLOR_IDS) {
      it(`fondo ${fondo} con color ${color} cumple AA en todos los pares`, () => {
        const p = cartaPalette(fondo, color);
        const issues = CARTA_CONTRAST_PAIRS.map((pair) => ({
          ...pair,
          ratio: contrastRatio(p[pair.fg], p[pair.bg]),
        }))
          .filter((r) => r.ratio < r.min)
          .map((r) => `${r.label}: ${r.ratio.toFixed(2)} < ${r.min}`);
        expect(issues).toEqual([]);
      });
    }
  }

  it('el fondo oscuro invierte los botones "+" y la barra del pedido', () => {
    expect(cartaPalette('oscura', 'tomate')).toMatchObject({
      ink: '#f5f1ee',
      onInk: '#141211',
      primary: '#ff7a5c',
      onPrimary: '#141211',
    });
    expect(cartaPalette('negra', 'dorado')).toMatchObject({ ink: '#e0a850', primary: '#e0a850' });
    expect(cartaPalette()).toMatchObject({ ink: '#ff8a00', primary: '#ff8a00' });
  });

  it('nombra las variables CSS como tokens.css', () => {
    expect(cartaCssVar('onPrimary')).toBe('--carta-on-primary');
    expect(cartaCssVar('noticeText')).toBe('--carta-notice-text');
  });

  it('aplica una variante cambiando solo las variables', () => {
    const root = document.createElement('div');
    applyCartaTheme(root, { fondo: 'oscura', color: 'verde' });
    expect(root.style.getPropertyValue('--carta-background')).toBe('#141211');
    expect(root.style.getPropertyValue('--carta-primary')).toBe('#4ade80');
    expect(root.style.colorScheme).toBe('dark');
    expect(root.dataset['scheme']).toBe('dark');
    applyCartaTheme(root, { fondo: 'vainilla', color: 'verde' });
    expect(root.dataset['scheme']).toBe('light');
  });

  it('aplica un color propio y en el fondo oscuro usa su versión aclarada', () => {
    const root = document.createElement('div');
    applyCartaTheme(root, { fondo: 'vainilla', color: '#7a2e8e' });
    expect(root.style.getPropertyValue('--carta-primary')).toBe('#7a2e8e');
    applyCartaTheme(root, { fondo: 'oscura', color: '#7a2e8e' });
    expect(root.style.getPropertyValue('--carta-primary')).not.toBe('#7a2e8e');
    expect(root.style.getPropertyValue('--carta-on-primary')).toBe('#141211');
  });

  it('lo que manda la API se valida: lo desconocido cae en carbón + naranja', () => {
    expect(themeFrom({ fondo: 'gris', color: 'azul' })).toEqual({ fondo: 'gris', color: 'azul' });
    expect(themeFrom({ fondo: 'oscura', color: '#7A2E8E' })).toEqual({
      fondo: 'oscura',
      color: '#7a2e8e',
    });
    expect(themeFrom({ fondo: 'aji', color: 'url(x)' })).toEqual({
      fondo: 'carbon',
      color: 'naranja',
    });
    expect(themeFrom(null)).toEqual({ fondo: 'carbon', color: 'naranja' });
  });

  it('guarda la apariencia en el teléfono para pintarla sin destello la próxima vez', () => {
    const store = new Map<string, string>();
    const storage = { setItem: (k: string, v: string) => store.set(k, v) } as unknown as Storage;
    rememberCartaTheme(storage, 'demo', { fondo: 'oscura', color: 'verde' });
    const saved = JSON.parse(store.get('carta:demo:tema')!);
    expect(saved).toMatchObject({ v: 1, dark: true });
    expect(saved.vars['--carta-background']).toBe('#141211');
    expect(saved.vars['--carta-primary']).toBe('#4ade80');
  });

  it('la vista previa por dirección solo acepta valores conocidos', () => {
    expect(themeFromQuery('?fondo=gris&color=azul')).toEqual({ fondo: 'gris', color: 'azul' });
    expect(themeFromQuery('?fondo=rosado&color=azul')).toEqual({ fondo: 'carbon', color: 'azul' });
    expect(themeFromQuery('')).toBeNull();
  });
});
