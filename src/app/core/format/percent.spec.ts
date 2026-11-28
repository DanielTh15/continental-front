import { formatBp, parseBp } from './percent';

describe('porcentajes en puntos básicos', () => {
  it('formatea con coma decimal', () => {
    expect(formatBp(299)).toBe('2,99 %');
    expect(formatBp(150)).toBe('1,5 %');
    expect(formatBp(0)).toBe('0 %');
  });

  it('lee lo que escribe la persona', () => {
    expect(parseBp('2,99')).toBe(299);
    expect(parseBp('2.99 %')).toBe(299);
    expect(parseBp('3')).toBe(300);
    expect(parseBp('0,1')).toBe(10);
  });

  it('rechaza más de 2 decimales, negativos y letras', () => {
    for (const bad of ['', '2,999', '-1', 'abc', '1,2,3']) expect(parseBp(bad), bad).toBeNull();
  });
});
