// v22 · La lista de obras no cambia de sitio al elegir una, y el tema que se elige es el que se ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { G } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { riesgoLaderaParte } from '../js/riesgo.js';
import { setProg, defaultProg } from '../js/progreso.js';
import { TEMAS } from '../data/temas.js';
import { render, UI } from '../js/ui/vista.js';
import { AJUSTES, elegirTema, temaVisible } from '../js/ui/temas.js';

cargarTextosDeDisco();
const app = {innerHTML: ''};
globalThis.document = {getElementById: () => app};
const pinta = () => { render(); return app.innerHTML; };
const orden = (h) => [...h.matchAll(/data-act="(\w+)"/g)].map(x => x[1]);

test('con una obra elegida sigue la misma lista, con esa marcada; al volver se reconoce', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 20}); G.phase = 'prep'; UI.screen = 'game'; UI.tab = 'obras';
  const antes = orden(pinta());
  G.sel = 'dique'; UI.ultimaObra = 'dique'; let h = pinta();
  assert.deepEqual(orden(h), antes);
  assert.ok(h.includes('data-scroll="obras"') && !h.includes('strip'));
  assert.match(h, /class="act sel[^"]*"[^>]*data-act="dique"/);
  G.sel = null; h = pinta();
  assert.match(h, /class="act ultima[^"]*"[^>]*data-act="dique"/);
  assert.ok(h.includes('data-go="endturn"'), 'recordarla no la deja elegida');
  UI.ultimaObra = null; assert.ok(!pinta().includes(' ultima'));
});

test('con el móvil en modo oscuro, el tema claro que se elige a mano se ve', () => {
  setProg(defaultProg());
  const claro = TEMAS.find(m => m.principal && !m.oscuro).id, oscuro = TEMAS.find(m => m.principal && m.oscuro).id;
  globalThis.matchMedia = () => ({matches: true});
  try {
    AJUSTES.nocheAuto = true; elegirTema(oscuro); assert.equal(temaVisible(), oscuro); assert.equal(AJUSTES.nocheAuto, true);
    elegirTema(claro); assert.equal(temaVisible(), claro); assert.equal(AJUSTES.nocheAuto, false);
  } finally { delete globalThis.matchMedia; }
});

test('DB-24: el aviso de la ladera enseña la probabilidad, no el desgaste', () => {
  AJUSTES.datos = false; UI.screen = 'game'; UI.tab = 'obras';
  let visto = 0;
  for (let semilla = 1; semilla <= 40; semilla++) {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla}); G.phase = 'prep';
    const p = riesgoLaderaParte(), linea = pinta().match(/<button class="estadobtn[\s\S]*?<\/button>/)[0];
    assert.equal(linea.includes('Ladera'), p >= 0.2);
    if (p >= 0.2) { visto++; assert.ok(linea.includes('Ladera: <b class="neg">' + Math.round(p * 100) + '%</b> de que se deslice')); }
  }
  assert.ok(visto > 0, 'ninguna semilla pone la ladera en peligro');
});
