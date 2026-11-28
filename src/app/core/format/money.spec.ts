import { formatCop, parseCop } from './money';

describe('pesos', () => {
  it('formatea sin centavos y con punto de miles', () => {
    expect(formatCop(12500)).toBe('$ 12.500');
    expect(formatCop(0)).toBe('$ 0');
    expect(formatCop(1_250_000)).toBe('$ 1.250.000');
  });

  it('lee lo que escribe la persona', () => {
    expect(parseCop('12500')).toBe(12500);
    expect(parseCop('12.500')).toBe(12500);
    expect(parseCop(' $ 12.500 ')).toBe(12500);
    expect(parseCop('0')).toBe(0);
  });

  it('rechaza centavos, letras y puntos mal puestos', () => {
    for (const bad of ['', '12,5', '12.5', 'abc', '-500', '1.20.000', '12.500,00'])
      expect(parseCop(bad), bad).toBeNull();
  });
});
