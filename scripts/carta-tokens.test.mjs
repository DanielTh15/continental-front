import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CARTA_TOKEN_KEYS, cartaCssVar, cartaPalette } from '../src/shared/theme/carta-presets.ts';

test('tokens.css de la carta = fondo Carbón con Naranja (paleta Continental)', () => {
  const css = readFileSync(new URL('../projects/carta-qr/src/tokens.css', import.meta.url), 'utf8');
  const vars = Object.fromEntries(
    [...css.matchAll(/(--carta-[a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [
      m[1],
      m[2].toLowerCase(),
    ]),
  );
  const palette = cartaPalette();
  for (const key of CARTA_TOKEN_KEYS) assert.equal(vars[cartaCssVar(key)], palette[key], key);
  assert.equal(Object.keys(vars).length, CARTA_TOKEN_KEYS.length);
});
