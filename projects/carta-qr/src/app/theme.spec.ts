import { contrastRatio } from '../../../../src/app/core/theme/contrast';
import {
  CARTA_COLOR_IDS,
  CARTA_CONTRAST_PAIRS,
  CARTA_FONDO_IDS,
  cartaCssVar,
  cartaPalette,
} from '../../../../src/shared/theme/carta-presets';
import { applyCartaTheme, themeFromQuery } from './theme';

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
    expect(cartaPalette()).toMatchObject({ ink: '#1c1917', primary: '#c4341a' });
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
  });

  it('la vista previa por dirección solo acepta valores conocidos', () => {
    expect(themeFromQuery('?fondo=gris&color=azul')).toEqual({ fondo: 'gris', color: 'azul' });
    expect(themeFromQuery('?fondo=rosado&color=azul')).toEqual({ fondo: 'clara', color: 'azul' });
    expect(themeFromQuery('')).toBeNull();
  });
});
