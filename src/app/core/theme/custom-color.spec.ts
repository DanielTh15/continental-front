import { contrastRatio } from './contrast';
import { customPalette, hexToOklch, oklchToHex, textOn } from './custom-color';
import { PRESETS } from './presets';

describe('color propio (OKLCH)', () => {
  it('ida y vuelta a OKLCH conserva el color', () => {
    for (const hex of ['#c9a227', '#1e88e5', '#0b0a08', '#ffffff', '#e53935']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('un amarillo claro en tema claro se oscurece hasta cumplir AA y conserva el tono', () => {
    const base = PRESETS.continental.light;
    const r = customPalette('#ffe066', base, false);
    expect(r.corrected).toBe(true);
    expect(contrastRatio(r.palette.primary, base.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(r.palette.onPrimary, r.palette.primary)).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(hexToOklch(r.palette.primary).h - hexToOklch('#ffe066').h)).toBeLessThan(8);
  });

  it('en oscuro un azul profundo se aclara; un color que ya se lee no se toca', () => {
    const dark = PRESETS.continental.dark;
    const blue = customPalette('#0d1b8c', dark, true);
    expect(blue.corrected).toBe(true);
    expect(contrastRatio(blue.palette.primary, dark.background)).toBeGreaterThanOrEqual(4.5);
    const gold = customPalette('#e0a850', dark, true);
    expect(gold.corrected).toBe(false);
    expect(gold.palette.primary).toBe('#e0a850');
    expect(contrastRatio(gold.palette.accent, dark.surface)).toBeGreaterThanOrEqual(3);
  });

  it('el texto encima es blanco o casi negro, el que más se lea', () => {
    expect(textOn('#000080')).toBe('#ffffff');
    expect(textOn('#ffe066')).toBe('#111111');
  });
});
