import { contrastIssues, contrastRatio } from './contrast';
import { cssVar, PRESET_IDS, PRESETS } from './presets';

describe('contraste de los temas (WCAG AA)', () => {
  it('calcula el contraste como WCAG', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#4f46e5', '#ffffff')).toBeCloseTo(6.29, 1);
  });

  for (const id of PRESET_IDS) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${PRESETS[id].name} (${mode === 'light' ? 'claro' : 'oscuro'}) cumple AA en todos los pares`, () => {
        const issues = contrastIssues(PRESETS[id][mode]).map(
          (i) => `${i.label}: ${i.ratio.toFixed(2)} < ${i.min}`,
        );
        expect(issues).toEqual([]);
      });
    }
  }

  it('los colores de estado se distinguen entre sí en cada tema (no solo por el icono)', () => {
    for (const id of PRESET_IDS) {
      for (const mode of ['light', 'dark'] as const) {
        const p = PRESETS[id][mode];
        expect(p.success, `${id} ${mode}`).not.toBe(p.danger);
        expect(p.warning, `${id} ${mode}`).not.toBe(p.danger);
      }
    }
  });

  it('el tema Continental coincide con los tokens por defecto de tokens.css', () => {
    expect(cssVar('textMuted')).toBe('--pos-text-muted');
    expect(cssVar('onPrimary')).toBe('--pos-on-primary');
  });
});
