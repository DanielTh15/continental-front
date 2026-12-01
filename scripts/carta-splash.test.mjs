import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** La entrada con el logo de la carta (index.html), en un navegador simulado. */
const html = readFileSync(new URL('../projects/carta-qr/src/index.html', import.meta.url), 'utf8');
const code = /<script id="carta-splash-boot">([\s\S]*?)<\/script>/.exec(html)?.[1];

function run(store = {}, { broken = false } = {}) {
  assert.ok(code, 'index.html de la carta debe tener <script id="carta-splash-boot">');
  const classes = [];
  const el = {
    removed: false,
    remove: () => (el.removed = true),
    classList: { add: (c) => classes.push(c) },
  };
  const timers = [];
  const sessionStorage = {
    getItem: (k) => {
      if (broken) throw new Error('bloqueado');
      return k in store ? store[k] : null;
    },
    setItem: (k, v) => (store[k] = v),
  };
  new Function('document', 'sessionStorage', 'setTimeout', code)(
    { getElementById: (id) => (id === 'carta-splash' ? el : null) },
    sessionStorage,
    (fn, ms) => timers.push({ fn, ms }),
  );
  return { el, classes, timers, store };
}

test('la primera vez muestra el logo 2 segundos y luego lo quita', () => {
  const r = run();
  assert.equal(r.store['carta:entrada'], '1');
  assert.equal(r.el.removed, false);
  assert.equal(r.timers[0].ms, 2000);
  r.timers[0].fn();
  assert.deepEqual(r.classes, ['carta-splash--out']);
  r.timers[1].fn();
  assert.equal(r.el.removed, true);
});

test('si ya lo vio en esta visita, abre la carta de una vez', () => {
  const r = run({ 'carta:entrada': '1' });
  assert.equal(r.el.removed, true);
  assert.equal(r.timers.length, 0);
});

test('sin almacenamiento igual muestra el logo y no se queda pegado', () => {
  const r = run({}, { broken: true });
  assert.equal(r.timers[0].ms, 2000);
});

test('el logo está en la carta y el HTML lo pide desde la carpeta brand', () => {
  assert.match(html, /src="brand\/logo\.webp"/);
  assert.match(html, /src="brand\/logo-tinta\.webp"/);
  const angular = JSON.parse(readFileSync(new URL('../angular.json', import.meta.url), 'utf8'));
  const assets = angular.projects['carta-qr'].architect.build.options.assets;
  assert.ok(assets.some((a) => a.input === 'public/brand' && a.output === 'brand'));
});
