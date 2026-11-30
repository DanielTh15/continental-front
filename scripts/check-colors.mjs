#!/usr/bin/env node
/**
 * Lint de colores fijos: ningún componente lleva colores literales.
 * Revisa src/ y la carpeta src de cada app en projects/ (la carta pública).
 * Los colores viven SOLO en src/styles/tokens.css, src/app/core/theme/presets.ts y los colores de
 * categoría (category-colors.ts); el resto usa
 * tokens (bg-primary, text-danger...).
 *
 *   npm run lint:colors
 *
 * Detecta: hexadecimales (#4f46e5), funciones de color (rgb(), hsl(), oklch()...), clases de la paleta
 * de Tailwind (bg-red-600, text-slate-500, border-white) y colores con nombre en CSS (color: red).
 * Una línea con el comentario `color-lint-ignore` se salta (úsalo solo con una razón escrita al lado).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOKENS_FILE = 'src/styles/tokens.css';
/** Únicos archivos con colores literales: los tokens por defecto y los temas predefinidos. */
export const COLOR_SOURCES = new Set([
  TOKENS_FILE,
  'src/app/core/theme/presets.ts',
  // Colores de categoría que elige el administrador (datos, nunca fondo de texto).
  'src/app/core/theme/category-colors.ts',
  // Carta pública (projects/carta-qr): su tema "Ají" y sus variables CSS.
  'src/shared/theme/carta-presets.ts',
  'projects/carta-qr/src/tokens.css',
]);
const EXTENSIONS = /\.(ts|html|css|scss)$/;

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black';
const UTILITIES =
  'bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|fill|stroke|from|via|to|outline|shadow|accent|caret|decoration|divide|placeholder|inset-shadow|drop-shadow';

const RULES = [
  {
    name: 'color hexadecimal',
    re: /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g,
  },
  { name: 'función de color', re: /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(/g },
  {
    name: 'clase de la paleta de Tailwind',
    re: new RegExp(
      `(?<![\\w-])(?:[a-z-]+:)*(?:${UTILITIES})-(?:${PALETTE})(?:-\\d{2,3})?(?:\\/\\d{1,3})?(?![\\w-])`,
      'g',
    ),
  },
];
const CSS_NAMED = {
  name: 'color con nombre en CSS',
  re: /(?:^|[;{\s])(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|fill|stroke|outline-color)\s*:\s*(?:red|blue|green|white|black|gray|grey|orange|yellow|purple|pink|brown|navy|teal|silver|gold)\b/g,
};

/** Hallazgos en un texto: [{ line, column, rule, match }]. */
export function findHardcodedColors(text, file = '') {
  const rules = /\.(css|scss)$/.test(file) ? [...RULES, CSS_NAMED] : RULES;
  const out = [];
  text.split(/\r?\n/).forEach((lineText, i) => {
    if (lineText.includes('color-lint-ignore')) return;
    for (const rule of rules) {
      for (const m of lineText.matchAll(rule.re)) {
        out.push({ line: i + 1, column: (m.index ?? 0) + 1, rule: rule.name, match: m[0].trim() });
      }
    }
  });
  return out;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(name)) yield path;
  }
}

export function checkProject(root) {
  const problems = [];
  const roots = [join(root, 'src')];
  const projects = join(root, 'projects');
  if (existsSync(projects))
    for (const name of readdirSync(projects)) {
      const src = join(projects, name, 'src');
      if (existsSync(src)) roots.push(src);
    }
  for (const path of roots.flatMap((r) => [...walk(r)])) {
    const rel = relative(root, path).split(sep).join('/');
    // Las fuentes de color y las pruebas (que verifican colores a propósito) no cuentan.
    if (COLOR_SOURCES.has(rel) || rel.endsWith('.spec.ts')) continue;
    for (const p of findHardcodedColors(readFileSync(path, 'utf8'), rel))
      problems.push({ file: rel, ...p });
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const problems = checkProject(root);
  if (problems.length === 0) {
    console.log(`Sin colores fijos fuera de ${[...COLOR_SOURCES].join(', ')}.`);
  } else {
    for (const p of problems)
      console.error(`${p.file}:${p.line}:${p.column}  ${p.rule}: ${p.match}`);
    console.error(
      `\n${problems.length} color(es) fijo(s). Usa los tokens semánticos (bg-primary, text-danger, border-line...).`,
    );
    process.exitCode = 1;
  }
}
