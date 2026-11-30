import { initials, sentenceCase } from './text';

describe('nombres de la carta con mayúscula inicial', () => {
  it('pasa a mayúscula inicial lo que viene TODO en mayúsculas', () => {
    expect(sentenceCase('LOMITO DE RES ENCEBOLLADO')).toBe('Lomito de res encebollado');
    expect(sentenceCase('PERROS')).toBe('Perros');
    expect(sentenceCase('  JUGOS   NATURALES ')).toBe('Jugos naturales');
  });

  it('respeta siglas, tamaños y marcas', () => {
    expect(sentenceCase('SALSA BBQ')).toBe('Salsa BBQ');
    expect(sentenceCase('PAPAS XL')).toBe('Papas XL');
    expect(sentenceCase('GASEOSA PET 600')).toBe('Gaseosa PET 600');
    expect(sentenceCase('JUGO HIT 350')).toBe('Jugo Hit 350');
    expect(sentenceCase('MR TEA')).toBe('Mr Tea');
    expect(sentenceCase('BBQ')).toBe('BBQ');
  });

  it('el nombre del restaurante y las iniciales siguen como son', () => {
    expect(sentenceCase('ESPECIAL FAST FOOD')).toBe('Especial Fast Food');
    expect(sentenceCase('JUGO HIT N. R')).toBe('Jugo Hit N. R');
  });

  it('las letras que son palabras ("y", "a") no se vuelven iniciales', () => {
    expect(sentenceCase('POLLO Y CERDO')).toBe('Pollo y cerdo');
    expect(sentenceCase('PECHUGA A LA PLANCHA')).toBe('Pechuga a la plancha');
  });

  it('pone las tildes que el Excel no trae', () => {
    expect(sentenceCase('TRIFASICO')).toBe('Trifásico');
    expect(sentenceCase('LOMITO SUIZO AL GRATIN')).toBe('Lomito suizo al gratín');
    expect(sentenceCase('ITALO SUIZO')).toBe('Ítalo suizo');
    expect(sentenceCase('MARACUYA')).toBe('Maracuyá');
  });

  it('no toca lo que el restaurante ya escribió con mayúsculas y minúsculas', () => {
    expect(sentenceCase('Hamburguesa de la Casa')).toBe('Hamburguesa de la Casa');
    expect(sentenceCase('iPhone')).toBe('iPhone');
    expect(sentenceCase('1.5 LITROS')).toBe('1.5 litros');
  });

  it('saca las iniciales del logo provisional', () => {
    expect(initials('FAST FOOD DEMO')).toBe('FF');
    expect(initials('La Brasa de Don Pepe')).toBe('BD');
    expect(initials('Ají')).toBe('A');
    expect(initials('123')).toBe('·');
  });
});
