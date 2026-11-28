import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findHardcodedColors } from './check-colors.mjs';

const rules = (text, file = 'x.html') =>
  findHardcodedColors(text, file).map((p) => `${p.rule}: ${p.match}`);

test('detecta colores fijos', () => {
  assert.deepEqual(rules('<div class="bg-red-600 p-2">'), [
    'clase de la paleta de Tailwind: bg-red-600',
  ]);
  assert.deepEqual(rules('<p class="hover:text-slate-500/80">'), [
    'clase de la paleta de Tailwind: hover:text-slate-500/80',
  ]);
  assert.deepEqual(rules('<p class="border-white">'), [
    'clase de la paleta de Tailwind: border-white',
  ]);
  assert.deepEqual(rules("const c = '#4f46e5';", 'a.ts'), ['color hexadecimal: #4f46e5']);
  assert.deepEqual(rules('a { background: rgb(0 0 0 / 50%); }', 'a.css'), [
    'función de color: rgb(',
  ]);
  assert.deepEqual(rules('a { color: red; }', 'a.css'), ['color con nombre en CSS: color: red']);
  assert.deepEqual(rules('<i class="bg-[#fff]">'), ['color hexadecimal: #fff']);
  assert.deepEqual(rules('<p class="text-red">'), ['clase de la paleta de Tailwind: text-red']);
});

test('acepta tokens semánticos y casos que no son colores', () => {
  assert.deepEqual(
    rules('<div class="bg-primary text-on-primary border-line bg-danger-soft">'),
    [],
  );
  assert.deepEqual(rules('<a href="#contenido">Saltar</a> &#123;'), []);
  assert.deepEqual(
    rules('a { background: color-mix(in oklab, var(--pos-primary) 14%, white-space); }', 'a.css'),
    [],
  );
  assert.deepEqual(rules('<p class="text-sm text-muted text-lg">'), []);
});

test('respeta color-lint-ignore en la línea', () => {
  assert.deepEqual(
    rules("const qr = '#000000'; // color-lint-ignore: el código QR debe ser negro puro", 'a.ts'),
    [],
  );
});
