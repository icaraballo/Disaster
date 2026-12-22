// v15 · Novedades y versión nueva: la versión dice lo mismo en todas partes, tiene sus novedades escritas y
// la pieza común es igual que la del vault.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { VERSION, NOVEDADES } from '../data/novedades.js';

const normal = (s) => s.replace(/\r\n/g, '\n');
const leer = (r) => normal(readFileSync(new URL('../' + r, import.meta.url), 'utf8'));

test('avisos: version.json y las novedades van con la versión del juego', () => {
  assert.equal(JSON.parse(leer('version.json')).version, VERSION);
  assert.ok(Array.isArray(NOVEDADES[VERSION]), 'faltan las novedades de la v' + VERSION + ' ([] si no hay nada que contar)');
  NOVEDADES[VERSION].forEach(n => assert.match(n, /^[+~-] /));
});

test('avisos: la pieza se carga antes que el juego y main.js la arranca lo primero', () => {
  const html = leer('index.html');
  assert.ok(html.includes('js/avisos-version.js') && html.indexOf('js/avisos-version.js') < html.indexOf('js/main.js'));
  assert.ok(leer('js/main.js').match(/^import .*$/m)[0].includes('./avisos.js'));
});

test('avisos: la copia es igual que la del vault', (t) => {
  const vault = new URL('../../Vault_Proyectos/Comun/avisos-version.js', import.meta.url);
  if (!existsSync(vault)) return t.skip('el vault no está al lado');
  assert.equal(leer('js/avisos-version.js'), normal(readFileSync(vault, 'utf8')));
});
