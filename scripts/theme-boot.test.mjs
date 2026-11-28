import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** El script de index.html que pinta el tema antes de Angular, ejecutado con un navegador simulado. */
const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const code = /<script id="theme-boot">([\s\S]*?)<\/script>/.exec(html)?.[1];

function run({ store = {}, systemDark = false } = {}) {
  assert.ok(code, 'index.html debe tener <script id="theme-boot">');
  const props = {};
  const attrs = {};
  const root = {
    style: { setProperty: (k, v) => (props[k] = v), colorScheme: '' },
    setAttribute: (k, v) => (attrs[k] = v),
  };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null) };
  const window = { matchMedia: () => ({ matches: systemDark }) };
  new Function('localStorage', 'document', 'window', code)(
    localStorage,
    { documentElement: root },
    window,
  );
  return { props, theme: attrs['data-theme'], scheme: root.style.colorScheme };
}

const cache = (mode) =>
  JSON.stringify({
    v: 1,
    mode,
    light: { '--pos-primary': 'L' },
    dark: { '--pos-primary': 'D', malicioso: 'x' },
  });

test('sin tema guardado no toca nada (rige tokens.css)', () => {
  assert.deepEqual(run(), { props: {}, theme: undefined, scheme: '' });
});

test('aplica el modo del restaurante', () => {
  assert.equal(run({ store: { 'pos:theme': cache('light') } }).props['--pos-primary'], 'L');
  assert.equal(run({ store: { 'pos:theme': cache('dark') } }).theme, 'dark');
});

test('"según el dispositivo" sigue al sistema', () => {
  assert.equal(run({ store: { 'pos:theme': cache('system') }, systemDark: true }).theme, 'dark');
  assert.equal(run({ store: { 'pos:theme': cache('system') }, systemDark: false }).theme, 'light');
});

test('la preferencia de este equipo gana sobre la del restaurante', () => {
  const r = run({ store: { 'pos:theme': cache('dark'), 'pos:mode': 'light' } });
  assert.equal(r.theme, 'light');
  assert.equal(r.scheme, 'light');
});

test('solo aplica variables --pos-* y no falla con datos dañados', () => {
  assert.deepEqual(Object.keys(run({ store: { 'pos:theme': cache('dark') } }).props), [
    '--pos-primary',
  ]);
  assert.doesNotThrow(() => run({ store: { 'pos:theme': '{roto' } }));
  assert.deepEqual(run({ store: { 'pos:theme': JSON.stringify({ v: 9 }) } }).props, {});
});
