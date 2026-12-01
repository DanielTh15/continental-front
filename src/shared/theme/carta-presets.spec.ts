import {
  CARTA_FONDO_IDS,
  CARTA_FONDOS,
  cartaPalette,
  contrastRatio,
  customColorProblem,
  darkVersion,
  fixCustomColor,
  mix,
} from './carta-presets';

describe('carta: color propio', () => {
  it('valida AA igual que la API: texto blanco encima y precios sobre el fondo claro', () => {
    expect(customColorProblem('#c4341a', 'clara')).toBeNull();
    expect(customColorProblem('#ffb3a7', 'clara')).toMatch(/texto blanco/);
    expect(customColorProblem('#d63f20', 'gris')).toMatch(/precios/);
    expect(customColorProblem('#d63f20', 'oscura')).toBeNull();
  });

  it('"Corregir automáticamente" da el color más parecido que cumple, del mismo tono', () => {
    for (const fondo of CARTA_FONDO_IDS) {
      for (const bad of ['#ffb3a7', '#d63f20', '#f2b705', '#4ade80', '#ffffff']) {
        const fixed = fixCustomColor(bad, fondo);
        expect(customColorProblem(fixed, fondo), `${bad} en ${fondo} → ${fixed}`).toBeNull();
      }
    }
    // Ya cumple: no lo toca.
    expect(fixCustomColor('#1d4ed8', 'clara')).toBe('#1d4ed8');
    // Solo lo oscurece: sigue siendo rojizo.
    const fixed = fixCustomColor('#ff6347', 'clara');
    expect(parseInt(fixed.slice(1, 3), 16)).toBeGreaterThan(parseInt(fixed.slice(3, 5), 16));
  });

  it('genera su versión para el fondo oscuro con AA (precio sobre el fondo y texto oscuro encima)', () => {
    const { background, surface } = CARTA_FONDOS.oscura;
    for (const hex of ['#c4341a', '#1d4ed8', '#15803d', '#7a2e8e', '#000000', '#ff7a5c']) {
      const d = darkVersion(hex);
      expect(contrastRatio(d, background), hex).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(d, surface), hex).toBeGreaterThanOrEqual(4.5);
    }
    // Un color que ya sirve en el oscuro se queda igual.
    expect(darkVersion('#ff7a5c')).toBe('#ff7a5c');
  });

  it('la paleta usa el color propio tal cual en fondos claros y su versión clara en el oscuro', () => {
    expect(cartaPalette('vainilla', '#7a2e8e').primary).toBe('#7a2e8e');
    expect(cartaPalette('oscura', '#7a2e8e').primary).toBe(darkVersion('#7a2e8e'));
    // Un valor que no se reconoce cae en el de por defecto.
    expect(cartaPalette('clara', 'fucsia').primary).toBe('#c4341a');
  });

  it('mezcla en sRGB', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#c4341a', '#c4341a', 0.3)).toBe('#c4341a');
  });
});
