import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CARTA_PRESETS, CARTA_TOKEN_KEYS, cartaCssVar } from '../src/shared/theme/carta-presets.ts';

/** Variables --carta-* de un bloque CSS. */
function vars(block) {
  return Object.fromEntries(
    [...block.matchAll(/(--carta-[a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [
      m[1],
      m[2].toLowerCase(),
    ]),
  );
}

test('tokens.css de la carta tiene los mismos colores que el tema "Ají"', () => {
  const css = readFileSync(new URL('../projects/carta-qr/src/tokens.css', import.meta.url), 'utf8');
  const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
  assert.ok(darkAt > 0, 'tokens.css debe tener el bloque oscuro');
  const light = vars(css.slice(0, darkAt));
  const dark = vars(css.slice(darkAt));
  for (const key of CARTA_TOKEN_KEYS) {
    const name = cartaCssVar(key);
    assert.equal(light[name], CARTA_PRESETS.aji.light[key], `${name} (claro)`);
    assert.equal(dark[name], CARTA_PRESETS.aji.dark[key], `${name} (oscuro)`);
  }
  assert.equal(Object.keys(light).length, CARTA_TOKEN_KEYS.length);
  assert.equal(Object.keys(dark).length, CARTA_TOKEN_KEYS.length);
});
