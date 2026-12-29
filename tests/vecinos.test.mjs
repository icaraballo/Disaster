// v20 · Los vecinos con historia: piden, se acuerdan, pesan lo justo en la partida y queda la crónica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco, listo } from './bots.mjs';
import { existe } from '../js/i18n.js';
import { VECINOS, PROTAGONISTAS, PALABRA, PAUTAS, CONFIANZA } from '../data/vecinos.js';
import { TEMPORADA, VECINOS_MINIMOS } from '../data/balance.js';
import { TOWNS } from '../data/pueblos.js';
import { OFICIOS_INICIALES } from '../data/gente.js';
import { G, setG } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { endTurn, production } from '../js/turnos.js';
import { toResult, choosePerk, chooseEvent, finish } from '../js/temporada.js';
import { responderTrato } from '../js/tratos.js';
import { partidaEntera } from '../js/guardado.js';
import { TIPOS, llamarALaPuerta, peticiones, peticionPendiente, responderPeticion, promesas, cumplida, reaccionar, cerrarPeticiones, anotarTurno,
  persona, confianza, ganas, cronica, casasConVida, enLaPlaza, hora, plaza } from '../js/vecinos.js';
import { render, UI } from '../js/ui/vista.js';

cargarTextosDeDisco();
const app = {innerHTML: ''};
globalThis.document = {getElementById: () => app};
const pinta = () => {
  UI.screen = 'game'; render(); const h = app.innerHTML;
  assert.ok(!/\[[A-Za-z0-9]+(?:\.[A-Za-z0-9_]+)+\]/.test(h), 'falta un texto: ' + (h.match(/\[[A-Za-z0-9]+(?:\.[A-Za-z0-9_]+)+\]/) || [])[0]);
  assert.ok(!/undefined|NaN|\[object|\{\w+\}/.test(h), 'valor roto: ' + (h.match(/.{30}(undefined|NaN|\[object|\{\w+\}).{10}/) || [])[0]);
  return h;
};

// Una temporada entera con el bot. responde(lista) dice a quién se le da la palabra; null: nadie llama nunca.
function temporada(semilla, responde, dibujar, town = 'villarrio') {
  newGame({town, alc: 'ingeniera', semilla});
  const bot = listo(3), cuentas = [];
  let guard = 0;
  while (G.phase !== 'end' && guard++ < 400) {
    if (dibujar) pinta();
    if (G.phase === 'forecast') {
      G.phase = 'prep';
      if (responde) { llamarALaPuerta(); cuentas.push(peticiones().length); if (peticionPendiente()) { if (dibujar) pinta(); responderPeticion(responde(peticiones())); } assert.ok(partidaEntera(JSON.parse(JSON.stringify(G)))); }
      continue;
    }
    if (G.phase === 'trato') { responderTrato(true); continue; }
    if (G.phase === 'prep') { bot.preparar(); if (dibujar) pinta(); endTurn(); continue; }
    if (G.phase === 'impact') { G.impact.shown = G.impact.events.length; if (dibujar) pinta(); toResult(); continue; }
    if (G.phase === 'result') { if (dibujar) pinta(); if (G.lost || G.idx === TEMPORADA - 1) finish(); else choosePerk(bot.mejora(G.result.offers).id); continue; }
    if (G.phase === 'event') chooseEvent(0);
  }
  assert.equal(G.phase, 'end'); if (dibujar) pinta();
  return {final: G.final, res: {...G.res}, hist: G.stats.hist, cuentas};
}

test('están todos los textos de cada vecino', () => {
  const faltan = [], pide = (c) => { if (!existe(c)) faltan.push(c); };
  for (const v of Object.values(VECINOS).flat()) {
    ['de', 'vuelveBien', 'vuelveMal', 'si', 'seVa'].forEach(k => pide(`vecinos.${v.id}.${k}`));
    Object.keys(CONFIANZA).forEach(k => pide(`vecinos.${v.id}.${k}`));
    ['bien', 'normal', 'mal'].forEach(k => { pide(`vecinos.${v.id}.voz.${k}`); pide(`vecinos.${v.id}.fin.${k}`); }); pide(`vecinos.${v.id}.fin.ido`);
    v.pide.forEach(k => { assert.ok(TIPOS[k], k); pide(`vecinos.${v.id}.pide.${k}`); });
  }
  for (const k of Object.keys(TIPOS)) {
    pide('vecinos.objetivo.' + k); if (k !== 'casa') pide('vecinos.como.' + k);
    ['cumplido', 'roto', 'sorpresa', 'no', ...(k === 'casa' ? ['cumplidoGolpe', 'rotoGolpe', 'negadoGolpe'] : [])].forEach(r => pide(`cronica.${k}.${r}`));
  }
  ['riada', 'temporal', 'incendio', 'tormenta', 'alud'].forEach(k => { pide('vecinos.viene.' + k); pide('vecinos.como.casa_' + k); });
  pide('cronica.seFue');
  for (let c = -2; c <= 2; c++) pide('vecinos.relacion.' + c);
  assert.deepEqual(faltan, []);
});

test('temporadas enteras con peticiones: todo se dibuja y queda en la crónica', () => {
  const vistos = new Set(), res = new Set();
  for (const town of Object.keys(TOWNS)) for (let s = 1; s <= 8; s++) {
    let n = 0;
    const {cuentas} = temporada(s, (l) => (n++ % 4 === 3 ? -1 : n % l.length), true, town);
    cuentas.forEach(c => vistos.add(c));
    G.diario.forEach(d => res.add(d.res.replace('Golpe', '')));
    assert.equal(cronica().sucesos.length, G.diario.length);
    assert.equal(cronica().finales.length, PROTAGONISTAS);
  }
  assert.deepEqual([...vistos].sort(), [0, 1, 2]);   // a veces nadie, a veces uno, a veces dos
  ['cumplido', 'roto', 'no', 'sorpresa'].forEach(r => assert.ok(res.has(r), 'nunca sale ' + r));
});

test('cada pueblo tiene los suyos, con oficios que hay siempre, y cada temporada salen tres', () => {
  const ids = Object.values(VECINOS).flat().map(v => v.id); assert.equal(new Set(ids).size, ids.length);
  for (const town of Object.keys(TOWNS)) {
    assert.ok(VECINOS[town].length >= PROTAGONISTAS); assert.equal(new Set(VECINOS[town].map(v => v.of)).size, VECINOS[town].length);
    VECINOS[town].forEach(v => assert.ok(OFICIOS_INICIALES.includes(v.of)));
    newGame({town, alc: 'ingeniera', semilla: 3}); assert.equal(Object.keys(G.vecinos).length, PROTAGONISTAS);
    assert.equal(new Set(G.workers.map(w => w.name)).size, G.workers.length);
  }
});

// Villarrío con los protagonistas que haga falta (cada temporada salen tres de cinco).
function con(...ids) {
  for (let s = 1; s < 200; s++) { newGame({town: 'villarrio', alc: 'ingeniera', semilla: s}); if (ids.every(id => G.vecinos[id])) { G.phase = 'prep'; return; } }
  assert.fail('no salen juntos');
}
const pide = (p) => { G.peticion = {idx: G.idx, voz: null, lista: [p]}; };

test('decir siempre que no, sin hacer nada de lo que piden, no cambia ni un número', () => {
  con('amaia'); const antes = JSON.stringify(G.res);
  pide({quien: 'amaia', tipo: 'comida', n: 99, estado: 'espera'}); responderPeticion(-1); cerrarPeticiones(); reaccionar();
  assert.equal(JSON.stringify(G.res), antes); assert.equal(confianza('amaia'), 0); assert.equal(G.reacciones.length, 0);
});

test('cumplir sube confianza y moral, y fallar las baja', () => {
  const caso = (estado, hecho) => {
    con('amaia'); G.res.comida = hecho ? 50 : 0; const m = G.res.moral;
    pide({quien: 'amaia', tipo: 'comida', n: 9, estado});
    cerrarPeticiones(); reaccionar(); reaccionar();   // dos veces: sólo cuenta una
    return [confianza('amaia'), G.diario.length, G.res.moral - m];
  };
  assert.deepEqual(caso('si', true), [1, 1, PALABRA.moral.cumplido]);
  assert.deepEqual(caso('si', false), [-2, 1, PALABRA.moral.roto]);
  assert.deepEqual(caso('no', true), [1, 1, PALABRA.moral.sorpresa]);
});

test('a la segunda que le fallas se va del pueblo, pero eso solo no hace perder', () => {
  con('amaia'); const falla = () => { G.res.comida = 0; pide({quien: 'amaia', tipo: 'comida', n: 9, estado: 'si'}); cerrarPeticiones(); reaccionar(); };
  falla(); assert.ok(!persona('amaia').gone); assert.ok(pinta());
  const pop = G.res.pop; G.idx = 1; falla();
  assert.ok(persona('amaia').gone); assert.equal(G.res.pop, pop - 1); assert.ok(G.reacciones[0].seFue);
  assert.equal(cronica().finales.find(f => f.quien === 'amaia').estado, 'ido'); G.phase = 'result'; G.snap = {...G.res}; G.result = {offers: []}; pinta();
  con('amaia'); G.vecinos.amaia.conf = -1; G.res.moral = 3; G.res.pop = VECINOS_MINIMOS; falla();
  assert.equal(G.res.moral, 1); assert.equal(G.res.pop, VECINOS_MINIMOS);
});

test('quien confía en ti rinde más y quien está dolido, menos', () => {
  con('joseba'); const w = persona('joseba'); G.alloc.talar = [w.id]; const base = production().madera;
  G.vecinos.joseba.conf = 2; assert.equal(production().madera, base + 1); assert.equal(ganas(w), 1);
  G.vecinos.joseba.conf = -1; assert.equal(production().madera, base - 1);
  G.alloc.talar = []; G.alloc.recaudar = [w.id]; assert.equal(production().dinero, 15 - PALABRA.rindeDinero);
});

test('prometer no talar se rompe si alguien tala, aunque sea un turno', () => {
  con('joseba'); pide({quien: 'joseba', tipo: 'bosque', estado: 'si'});
  assert.ok(cumplida(promesas()[0]));
  G.alloc.talar = [persona('joseba').id]; anotarTurno(); G.alloc.talar = [];
  assert.ok(!cumplida(promesas()[0]));
});

test('el mapa cuenta cómo están: luces, humo y plaza', () => {
  con('edurne');
  const luces = () => Object.values(casasConVida()).filter(c => c.luz).length;
  G.res.moral = 100; const alta = luces(); G.res.moral = 10; assert.ok(luces() < alta);
  const casa = persona('edurne').home; G.vecinos.edurne.conf = 2; assert.deepEqual(casasConVida()[casa], {luz: true, humo: true});
  G.res.moral = 100; G.vecinos.edurne.conf = -2; assert.deepEqual(casasConVida()[casa], {luz: false, humo: false});
  assert.equal(hora(), 0); assert.deepEqual(enLaPlaza(), []);
  G.turn = G.maxTurns; assert.equal(hora(), 1);
  const van = enLaPlaza(); assert.ok(van.length >= 2 && plaza() != null);
  assert.ok(!van.includes(persona('edurne').id));   // dolida: se queda en casa
  G.res.moral = 20; assert.deepEqual(enLaPlaza(), []);
});

test('una partida guardada de antes, sin vecinos con historia, sigue igual', () => {
  con('edurne'); ['vecinos', 'diario', 'peticion', 'reacciones'].forEach(k => delete G[k]);
  llamarALaPuerta(); pinta(); endTurn(); reaccionar(); assert.equal(cronica(), null); setG(null);
});

test('arriba, lo de decidir; lo que peligra se ve aunque esté plegado', () => {
  con('edurne'); UI.tab = 'obras'; const fila = () => pinta().match(/<button class="estadobtn.*?<\/button>/s)[0];
  G.res.comida = 40; G.res.riesgo = 0; assert.ok(!fila().includes('mal'));
  G.res.moral = 20; assert.ok(fila().includes('Moral <b class="neg">')); G.res.moral = 70; G.res.pop = 31; assert.ok(fila().includes('Vecinos <b class="neg">'));
  UI.tab = 'producir'; assert.ok(!pinta().includes('estadobtn') && app.innerHTML.includes('>Ladera<')); UI.tab = 'obras';
});

test('cada pauta tiene un puesto por desastre', () => { PAUTAS.forEach(p => assert.equal(p.length, TEMPORADA)); });
