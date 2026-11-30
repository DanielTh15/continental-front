import {
  CARTA_CONTRAST_PAIRS,
  CARTA_PRESET_IDS,
  CARTA_PRESETS,
  cartaCssVar,
} from '../../../../src/shared/theme/carta-presets';
import { contrastRatio } from '../../../../src/app/core/theme/contrast';

describe('tema de la carta (WCAG AA)', () => {
  for (const id of CARTA_PRESET_IDS) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${CARTA_PRESETS[id].name} (${mode === 'light' ? 'claro' : 'oscuro'}) cumple AA en todos los pares`, () => {
        const p = CARTA_PRESETS[id][mode];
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

  it('nombra las variables CSS como tokens.css', () => {
    expect(cartaCssVar('onPrimary')).toBe('--carta-on-primary');
    expect(cartaCssVar('surfaceMuted')).toBe('--carta-surface-muted');
  });
});
