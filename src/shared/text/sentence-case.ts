/**
 * Los nombres de la carta vienen como los escribió el restaurante, muchas veces en MAYÚSCULAS
 * ("LOMITO DE RES ENCEBOLLADO"). La carta pública (y la vista previa de Apariencia) los muestra con
 * mayúscula inicial ("Lomito de res encebollado"), pero respeta lo que debe seguir en mayúsculas o
 * con su forma propia: siglas y tamaños (BBQ, XL, PET), marcas (Hit, Mr Tea), el nombre del
 * restaurante (Fast Food) e iniciales.
 */

/** Palabras con una forma fija, escritas como deben verse. */
const FIXED: Record<string, string> = {
  bbq: 'BBQ',
  xl: 'XL',
  xxl: 'XXL',
  pet: 'PET',
  ml: 'ml',
  hit: 'Hit',
  mr: 'Mr',
  tea: 'Tea',
  coca: 'Coca',
  cola: 'Cola',
  pepsi: 'Pepsi',
  postobon: 'Postobón',
  // Tildes que el Excel original no trae.
  trifasico: 'trifásico',
  maracuya: 'maracuyá',
  nispero: 'níspero',
  gratin: 'gratín',
  limon: 'limón',
  jamon: 'jamón',
  maiz: 'maíz',
  platano: 'plátano',
  escoces: 'escocés',
  escoses: 'escocés',
  italo: 'ítalo',
  pina: 'piña',
};

/** Frases que son nombres propios. */
const PHRASES: [RegExp, string][] = [[/\bfast food\b/gi, 'Fast Food']];

/** Palabras de una letra que son palabras de verdad (no iniciales). */
const SPANISH_LETTERS = new Set(['y', 'a', 'o', 'e', 'u']);

/**
 * "LOMITO DE RES ENCEBOLLADO" → "Lomito de res encebollado"; "SALSA BBQ XL" → "Salsa BBQ XL";
 * "ESPECIAL FAST FOOD" → "Especial Fast Food". Un texto que ya viene en minúsculas o mixto se
 * respeta: solo se corrige el que está TODO en mayúsculas.
 */
export function sentenceCase(raw: string): string {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (!text || text !== text.toUpperCase()) return text;
  let out = text.toLowerCase().replace(/[\p{L}\p{N}]+/gu, (word, offset: number, all: string) => {
    const fixed = FIXED[word];
    if (fixed) return fixed;
    // Inicial: una letra seguida de punto ("N. R") o una letra suelta que no es palabra española.
    if (/^\p{L}$/u.test(word) && (all[offset + 1] === '.' || !SPANISH_LETTERS.has(word)))
      return word.toUpperCase();
    return word;
  });
  for (const [re, phrase] of PHRASES) out = out.replace(re, phrase);
  // Mayúscula a la primera letra, salvo que el nombre empiece por un número ("1.5 litros").
  return out.replace(
    /^([^\p{L}\p{N}]*)(\p{L})/u,
    (_m, lead: string, first: string) => lead + first.toUpperCase(),
  );
}

/** Iniciales para el logo provisional: "FAST FOOD DEMO" → "FF". */
export function initials(name: string): string {
  const words = name
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w) && !/^(de|del|la|el|los|las|y|demo)$/i.test(w));
  return (
    words
      .slice(0, 2)
      .map((w) => w.match(/\p{L}/u)![0].toUpperCase())
      .join('') || '·'
  );
}
