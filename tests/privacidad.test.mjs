// v21 · Privacidad: la página existe, se llega desde el menú, va dentro de la app y dice lo que el juego hace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cargarTextosDeDisco } from './bots.mjs';
import { VERSION } from '../data/novedades.js';
import { UI, render } from '../js/ui/vista.js';

cargarTextosDeDisco();
const leer = (r) => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const pagina = leer('privacidad.html');

test('privacidad: el menú la enlaza al lado de la versión', () => {
  const app = {innerHTML: '', classList: {toggle() {}, add() {}, remove() {}}, querySelector: () => null, querySelectorAll: () => []};
  const antes = globalThis.document;
  globalThis.document = {getElementById: () => app, body: {classList: app.classList, dataset: {}}, querySelector: () => null, querySelectorAll: () => [], activeElement: null};
  try { UI.screen = 'menu'; render(); } finally { globalThis.document = antes; }
  assert.match(app.innerHTML, new RegExp('v' + VERSION + ' · <a [^>]*href="privacidad\\.html"'));
});

test('privacidad: se puede volver, hay contacto y no carga nada', () => {
  assert.ok(pagina.includes('href="./"'), 'falta el enlace para volver');
  assert.ok(pagina.includes('mailto:inigo.caraballo.apps@gmail.com'));
  assert.ok(!/<script|<link|https?:\/\//.test(pagina));
});

test('privacidad: la app la lleva dentro y no queda debajo de la barra de estado', () => {
  assert.ok(leer('app-android/copiar-web.mjs').includes("'privacidad.html'"));
  // Capacitor sólo deja de poner el margen si la página pide viewport-fit=cover.
  assert.ok(!/<meta name="viewport"[^>]*viewport-fit/.test(pagina));
});

// Si falla una de estas dos, no basta con arreglar la prueba: hay que contarlo en privacidad.html.
test('privacidad: la app no pide más permisos que los que dice la página', () => {
  const permisos = [...leer('app-android/android/app/src/main/AndroidManifest.xml').matchAll(/uses-permission[^>]*"android\.permission\.(\w+)"/g)].map(x => x[1]);
  assert.deepEqual(permisos, ['INTERNET']);
});

test('privacidad: el juego no guarda nada que no diga la página', () => {
  const ficheros = readdirSync(new URL('../js/', import.meta.url), {recursive: true}).map(f => String(f).replace(/\\/g, '/')).filter(f => f.endsWith('.js') && !f.startsWith('vendor/'));
  const claves = new Set(ficheros.flatMap(f => [...leer('js/' + f).matchAll(/CLAVE\w* = '([^']+)'/g)].map(x => x[1])));
  assert.deepEqual([...claves].sort(), ['disaster-ajustes', 'disaster-partida', 'villarrio-progress']);
});
