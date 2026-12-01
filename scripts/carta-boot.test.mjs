import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** El script de la carta pública que aplica la apariencia antes de Angular, en un navegador simulado. */
const html = readFileSync(new URL('../projects/carta-qr/src/index.html', import.meta.url), 'utf8');
const code = /<script id="carta-boot">([\s\S]*?)<\/script>/.exec(html)?.[1];

function run({ path = '/c/demo', store = {} } = {}) {
  assert.ok(code, 'index.html de la carta debe tener <script id="carta-boot">');
  const props = {};
  const root = { style: { setProperty: (k, v) => (props[k] = v), colorScheme: '' }, dataset: {} };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null) };
  const fetched = [];
  const window = { fetch: (url) => (fetched.push(url), 'promesa') };
  new Function('localStorage', 'document', 'window', 'location', 'fetch', code)(
    localStorage,
    { documentElement: root },
    window,
    { pathname: path },
    window.fetch,
  );
  return { props, scheme: root.style.colorScheme, fetched, early: window.__carta };
}

const cache = (vars, dark = false) => JSON.stringify({ v: 1, dark, vars });

test('sin apariencia guardada no toca los colores, pero ya pide la carta', () => {
  const r = run();
  assert.deepEqual(r.props, {});
  assert.deepEqual(r.fetched, ['/api/public/carta/demo']);
  assert.equal(r.early, 'promesa');
});

test('aplica la apariencia que este teléfono ya vio de ESE restaurante', () => {
  const store = {
    'carta:demo:tema': cache({ '--carta-background': '#141211' }, true),
    'carta:otro:tema': cache({ '--carta-background': '#ffffff' }),
  };
  const r = run({ path: '/c/DEMO/', store });
  assert.deepEqual(r.props, { '--carta-background': '#141211' });
  assert.equal(r.scheme, 'dark');
});

test('ignora variables ajenas, valores que no son colores y datos dañados', () => {
  const store = {
    'carta:demo:tema': cache({
      '--carta-primary': '#c4341a',
      '--otra': '#000000',
      '--carta-text': 'url(javascript:alert(1))',
    }),
  };
  assert.deepEqual(run({ store }).props, { '--carta-primary': '#c4341a' });
  assert.deepEqual(run({ store: { 'carta:demo:tema': '{roto' } }).props, {});
});

test('fuera de /c/<código> no hace nada', () => {
  const r = run({ path: '/' });
  assert.deepEqual(r.fetched, []);
});
