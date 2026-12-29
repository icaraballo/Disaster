// v17 · Que el juego no mienta, que diga por qué se pierde y que no se pierdan partidas (auditoría de la v16).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco, listo, jugar } from './bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { TEMPORADA, VECINOS_MINIMOS } from '../data/balance.js';
import { BUILD } from '../data/casillas.js';
import { t, existe } from '../js/i18n.js';
import { G, T, setG } from '../js/estado.js';
import { inyectarAzar, mulberry32, estadoAzar } from '../js/azar.js';
import { newGame, newForecast } from '../js/partida.js';
import { endTurn, production } from '../js/turnos.js';
import { startImpact, probLadera } from '../js/desastres.js';
import { riskFor, riesgoLadera, simularFuego, tileRisks } from '../js/riesgo.js';
import { ofrecerRegalo, elegirRegalo } from '../js/tratos.js';
import { choosePerk, finish, toResult } from '../js/temporada.js';
import { PERKS } from '../js/mejoras.js';
import { PROG, setProg, defaultProg, empezarReto, retoSinGastar, mergeProg } from '../js/progreso.js';
import { guardarPartida, continuarPartida, migrarGuardado, leerResumenGuardado, falloGuardado, limpiarFalloGuardado, CLAVE_PARTIDA } from '../js/guardado.js';
import { render, UI } from '../js/ui/vista.js';
import { AJUSTES } from '../js/ui/temas.js';

cargarTextosDeDisco();
const app = {_h: '', set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }};
globalThis.document = {getElementById: () => app};
const pinta = () => { render(); return app.innerHTML; };
function conAlmacen(fn, setItem) {
  const m = new Map();
  globalThis.localStorage = {getItem: k => m.has(k) ? m.get(k) : null, setItem: setItem || ((k, v) => m.set(k, String(v))), removeItem: k => m.delete(k)};
  try { return fn(m); } finally { delete globalThis.localStorage; limpiarFalloGuardado(); }
}

// Juega el mismo impacto M veces y cuenta cuántas se daña cada edificio, y cuántas cae la ladera.
function deVerdad(M) {
  const foto = JSON.stringify(G), antes = JSON.parse(foto).tiles, n = antes.map(() => 0); let cae = 0;
  for (let k = 0; k < M; k++) {
    setG(JSON.parse(foto)); inyectarAzar(mulberry32(k), mulberry32(k * 104729 + 5)); startImpact();
    G.tiles.forEach((x, i) => { if (BUILD.has(antes[i].t) && !antes[i].dmg && (x.dmg || x.t !== antes[i].t)) n[i]++; });
    if (G.impact.events.some(e => (e.tiles || []).some(q => q[1] === 'slide'))) cae++;
  }
  setG(JSON.parse(foto));
  return {p: n.map(v => v / M), ladera: cae / M};
}
const preparar = (town, tipos, I, cambia = () => {}) => {
  newGame({town, alc: 'ingeniera', semilla: 4}); cambia();
  G.fc.real = tipos; G.fc.I = I;
};
// (el margen cubre el ruido de contar 1.500 impactos y 1.000 simulaciones de fuego)
function compara(nombre, tope = 0.05) {
  const dice = riskFor(G.fc.real, G.fc.I), lad = riesgoLadera(G.fc.real, G.fc.I), pasa = deVerdad(1500);
  dice.forEach((v, i) => { if (BUILD.has(T(i).t)) assert.ok(Math.abs(v - pasa.p[i]) < tope, `${nombre}, casilla ${i}: dice ${v.toFixed(2)} y pasa ${pasa.p[i].toFixed(2)}`); });
  assert.ok(Math.abs(lad - pasa.ladera) < tope, `${nombre}, ladera: dice ${lad.toFixed(2)} y pasa ${pasa.ladera.toFixed(2)}`);
}

// ---------- 1. que el juego no mienta ----------
test('el mapa de riesgo dice lo que pasa: fuego (con y sin cortafuegos, seco) y su efecto en la ladera', () => {
  for (const town of Object.keys(TOWNS)) for (const I of [1, 3]) { preparar(town, ['incendio'], I); compara(`incendio ${I} en ${town}`, 0.07); }
  preparar('villarrio', ['incendio'], 2, () => { [7, 8, 14].forEach(i => { T(i).t = 'X'; }); G.dry = true; }); compara('incendio seco con cortafuegos', 0.07);
  preparar('villarrio', ['incendio'], 2, () => G.tiles.forEach(x => { if (x.t === 'B') x.t = 'P'; })); compara('incendio sin bosques', 0.07);
});

test('el mapa de riesgo dice lo que pasa: riada con la ladera desgastada (tope del 100 %)', () => {
  for (const riesgo of [10, 25, 60, 95]) { preparar('villarrio', ['riada'], 3, () => { G.res.riesgo = riesgo; }); compara('riada con ladera ' + riesgo); }
  preparar('villarrio', ['riada'], 3, () => { G.res.riesgo = 95; });
  assert.equal(riesgoLadera(['riada'], 3), 1); assert.ok(probLadera(['riada'], 3) <= 1);
});

test('el mapa de riesgo cuenta las bombas de achique, los sacos y los jefes de agua', () => {
  preparar('errekalde', ['riada'], 3, () => { G.res.riesgo = 0; });
  const sin = riskFor(['riada'], 3).reduce((a, b) => a + b, 0);
  G.perks.bomba = true;
  assert.ok(riskFor(['riada'], 3).reduce((a, b) => a + b, 0) < sin - 0.5, 'con bombas hay menos riesgo');
  compara('riada con bombas', 0.12);   // (el agua de dos casillas vecinas no es independiente: aproximación)
  const ultimo = (town, id, cambia) => {
    let s = 1; do { newGame({town, alc: 'ingeniera', semilla: s++}); } while (G.jefe !== id);
    G.idx = TEMPORADA - 1; newForecast(); G.res.riesgo = 0; cambia();
  };
  ultimo('arrieta', 'marDeFondo', () => G.tiles.forEach(x => { if (x.t === 'C') x.sacos = true; })); compara('mar de fondo con sacos');
  ultimo('errekalde', 'riadaTemporal', () => G.tiles.forEach(x => { if (x.t === 'C') x.sacos = true; })); compara('riada y temporal con sacos', 0.08);
});

test('mirar el mapa de riesgo no gasta el azar del juego y da siempre lo mismo', () => {
  preparar('villarrio', ['incendio'], 2);
  const antes = JSON.stringify(estadoAzar()), a = riskFor(['incendio'], 2), b = riskFor(['incendio'], 2);
  assert.deepEqual(a, b); assert.equal(JSON.stringify(estadoAzar()), antes);
  assert.equal(simularFuego(2, false), simularFuego(2, false), 'reutiliza el cálculo');
});

test('la ladera: la ficha y el aviso dicen la probabilidad real, y el número es el desgaste', () => {
  preparar('villarrio', ['riada'], 1, () => { G.res.riesgo = 25; });
  G.phase = 'prep'; UI.screen = 'game'; UI.tab = 'aviso'; G.fc.decoy = ['riada'];
  const p = Math.round(riesgoLadera(['riada'], 1) * 100);
  assert.ok(p > 60, 'con riada y 25 de desgaste, casi seguro');
  assert.ok(pinta().includes(t('ui.warn.ladera', {n: p})), 'el aviso dice ' + p + ' %');
  const ficha = tileRisks(G.LADERA[0]).map(x => x[1]).join(' ');
  assert.ok(ficha.includes('riada ' + p + '%') && ficha.includes('Desgaste de la ladera: 25.'));
  assert.ok(!/25%/.test(app.innerHTML), 'el desgaste ya no se escribe como un porcentaje');
});

test('el parte dice los turnos que quedan de verdad', () => {
  preparar('villarrio', ['riada'], 1); G.phase = 'prep'; UI.screen = 'game'; UI.tab = 'aviso';
  assert.equal(G.maxTurns, 3);
  assert.ok(pinta().includes('Llega en 3 turnos')); G.turn = 2; assert.ok(pinta().includes('Llega en 2 turnos'));
  G.turn = 3; assert.ok(pinta().includes('Llega al acabar este turno'));
});

test('el parte del jefe: una sola opción, sin sondeo inventado ni «puede fallar»', () => {
  for (const town of Object.keys(TOWNS)) {
    newGame({town, alc: 'ingeniera', semilla: 3}); G.idx = TEMPORADA - 1; newForecast(); G.phase = 'forecast'; UI.screen = 'game';
    const h = pinta();
    assert.ok(!h.includes('>0%<') && (h.match(/class="bar"/g) || []).length === 1, town);
    assert.ok(!/Sondeo confirmado|puede fallar|Precisión/.test(h), town);
    assert.ok(h.includes(t('ui.parte.comentario.jefe')));
  }
});

test('informe final: causas con texto, gráfica que no se sale y edificios (no golpes) dañados', () => {
  assert.ok(existe('causas.plaga'));
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3});
  G.stats.hist = [{n: 1, types: ['plaga'], pop: 114, moral: 50, dmg: 1}]; G.stats.cause = {plaga: 3}; G.phase = 'end'; G.final = 1; UI.screen = 'game'; G.unlocked = [];
  const h = pinta();
  assert.ok(h.includes('La plaga (3)'));
  for (const m of h.matchAll(/cy="([-\d.]+)"/g)) assert.ok(+m[1] >= 0, 'un punto se sale de la gráfica');
  for (let s = 1; s <= 30; s++) {
    newGame({town: 'errekalde', alc: 'ingeniera', semilla: s}); G.fc.real = ['riada', 'tormenta']; G.fc.I = 3; G.res.riesgo = 80;
    const edificios = G.tiles.filter(x => BUILD.has(x.t)).length;
    startImpact(); assert.ok(G.lastDmg <= edificios, G.lastDmg + ' dañados de ' + edificios);
    assert.equal(G.lastDmg, G.tiles.filter((x, i) => BUILD.has(G.snapTiles[i].t) && (x.dmg || x.t !== G.snapTiles[i].t)).length);
  }
});

test('quien llega al pueblo se anuncia, y la voluntaria es una médica', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3}); ofrecerRegalo(); G.regalos[0] = {id: 'persona'}; elegirRegalo(0);
  UI.screen = 'game'; assert.match(G.msg, /se une al pueblo/); assert.ok(pinta().includes(G.msg));
  let vistos = 0;
  for (let s = 1; s <= 30; s++) {
    newGame({town: 'villarrio', alc: 'enfermera', semilla: s}); G.phase = 'result'; G.tratos = [];
    PERKS.find(p => p.id === 'voluntaria').ok(); choosePerk('voluntaria');
    assert.equal(G.workers.at(-1).g, 'f'); assert.equal(G.workers.at(-1).of, 'medico');
    if (G.phase === 'forecast') { vistos++; assert.match(G.msg, /médica\) se une al pueblo/); }
  }
  assert.ok(vistos > 0);
});

test('las obras dicen los números de esta partida', () => {
  preparar('villarrio', ['tormenta'], 1); G.phase = 'prep'; UI.screen = 'game'; UI.tab = 'obras';
  const desc = (k) => { G.sel = k; const h = pinta(); G.sel = null; return h; };
  assert.ok(desc('pararrayos').includes('Aguanta 3 rayos')); assert.ok(desc('muro').includes('baja 15')); assert.ok(desc('refugio').includes('Caben 3 familias. Solo uno.'));
  Object.assign(G.perks, {herreria: true, escalonado: true, refugioAmpliado: true});
  assert.ok(desc('pararrayos').includes('Aguanta 4 rayos')); assert.ok(desc('muro').includes('baja 30')); assert.ok(desc('refugio').includes('Caben 5 familias'));
  G.perks.cobre = true; assert.ok(desc('pararrayos').includes('no se queman'));
  assert.ok(!/\{\w+\}/.test(desc('evacuar')));
});

// ---------- 2. decir por qué se pierde ----------
test('el mínimo de vecinos está a la vista y se avisa antes de perder', () => {
  preparar('villarrio', ['riada'], 1); G.phase = 'prep'; UI.screen = 'game'; UI.tab = 'aviso';
  AJUSTES.datos = true;   // v20: en un desplegable; cuando peligra se ve también plegado
  let h = pinta(); AJUSTES.datos = false; assert.ok(h.includes('mín. ' + VECINOS_MINIMOS) && !h.includes('y se acabó'));
  G.res.pop = 35; h = pinta(); assert.ok(h.includes('3 casas dañadas') && h.includes('<span class="neg">35</span>'));
  G.res.pop = 31; assert.ok(pinta().includes('una sola casa dañada'));
  const casa = G.tiles.findIndex(x => x.t === 'C');
  assert.ok(tileRisks(casa).some(r => /−2 vecinos y −6 de moral/.test(r[1])));
  T(casa).evac = true; assert.ok(tileRisks(casa).some(r => /no se marcha nadie/.test(r[1])));
  setG(null); UI.screen = 'menu'; UI.howto = true; h = pinta(); UI.howto = false;
  assert.ok(h.includes('se marchan 2 vecinos') && h.includes('menos de 30 vecinos (empiezas con 40)'));
});

test('al perder por vecinos, el juego dice cuántos quedaban y cuántos hacían falta', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3}); G.res.pop = 27; G.lastDmg = 0; toResult();
  assert.match(G.lost, /quedan 27 y hacen falta 30/);
});

// ---------- 3. no perder partidas ----------
test('una partida guardada a medias se descarta; las enteras se guardan y continúan en todas las fases', () => conAlmacen((m) => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3}); ofrecerRegalo(); guardarPartida();
  const bueno = m.get(CLAVE_PARTIDA);
  assert.ok(migrarGuardado(JSON.parse(bueno)));
  for (const k of ['phase', 'turn', 'maxTurns', 'res', 'workers', 'alloc', 'perks', 'fc', 'desanimados', 'stats', 'busy', 'regalos']) {
    const s = JSON.parse(bueno); delete s.G[k]; assert.equal(migrarGuardado(s), null, 'sin ' + k);
    m.set(CLAVE_PARTIDA, JSON.stringify(s)); assert.equal(continuarPartida(), false); assert.equal(m.has(CLAVE_PARTIDA), false, 'se descarta sin ' + k);
  }
  // en cada fase de partidas enteras (con el bot), lo guardado siempre se puede continuar
  const fases = new Set();
  for (const alc of ['ingeniera', 'tesorero', 'enfermera']) {
    const bot = listo(5), espia = {...bot};
    for (const k of ['preparar', 'mejora', 'evento', 'regalo', 'trato']) espia[k] = (...a) => { fases.add(G.phase); guardarPartida(); assert.ok(migrarGuardado(JSON.parse(m.get(CLAVE_PARTIDA))), alc + ' en ' + G.phase); return bot[k](...a); };
    for (let s = 1; s <= 6; s++) jugar({town: 'arrieta', alc, semilla: s}, espia);
  }
  for (const f of ['prep', 'result', 'event', 'regalo', 'trato']) assert.ok(fases.has(f), f);
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3}); startImpact(); guardarPartida(); assert.ok(continuarPartida()); assert.equal(G.phase, 'impact');
}));

test('si no se puede guardar, se dice durante la partida', () => conAlmacen(() => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3}); G.phase = 'prep'; UI.screen = 'game';
  assert.equal(guardarPartida(), false); assert.equal(falloGuardado, 'guardar');
  assert.ok(pinta().includes(t('ui.menu.falloGuardarJugando')));
}, () => { throw new Error('lleno'); }));

test('con los datos del sitio bloqueados, el juego sigue y lo avisa', () => {
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, get() { throw new Error('SecurityError'); }});
  try {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla: 3});
    assert.equal(guardarPartida(), false); assert.equal(falloGuardado, 'guardar'); assert.equal(leerResumenGuardado(), null); assert.equal(continuarPartida(), false);
  } finally { delete globalThis.localStorage; limpiarFalloGuardado(); }
});

test('antes de pisar una temporada a medias se pregunta', () => conAlmacen(() => {
  newGame({town: 'arrieta', alc: 'tesorero', semilla: 3}); G.idx = 2; guardarPartida(); setG(null);
  UI.screen = 'menu'; UI.confirma = 'daily';
  const h = pinta(); UI.confirma = null;
  assert.ok(h.includes('desastre 3 de 8 en Arrieta, con el tesorero') && h.includes('data-go="continue"') && h.includes('data-go="daily" data-seguro="1"'));
  assert.ok(!pinta().includes('role="dialog"'));
}));

test('reto diario: sólo cuenta el primer intento del día; repetirlo no toca el progreso', () => {
  setProg(defaultProg());
  const hoy = '2026-12-28', gana = () => { Object.assign(G.res, {pop: 60, moral: 90}); G.idx = TEMPORADA - 1; G.tiles.forEach(x => { if (x.t === 'U' || x.t === 'V') x.t = 'P'; }); finish(); };
  assert.ok(retoSinGastar(hoy));
  newGame({daily: hoy}); G.retoCuenta = empezarReto(hoy); assert.equal(G.retoCuenta, true); gana();
  assert.equal(PROG.retoOro, 1); assert.equal(G.practica, undefined);
  const antes = JSON.stringify(PROG);
  newGame({daily: hoy}); G.retoCuenta = empezarReto(hoy); assert.equal(G.retoCuenta, false); gana();
  assert.equal(JSON.stringify(PROG), antes, 'la práctica no cambia el progreso'); assert.ok(G.practica); assert.equal(G.medalla, 'oro');
  UI.screen = 'game'; assert.ok(pinta().includes('Partida de práctica'));
  assert.ok(empezarReto('2026-12-29'), 'al día siguiente vuelve a contar');
  assert.equal(mergeProg({retoDia: '2026-12-29'}, {retoDia: '2026-12-28'}).retoDia, '2026-12-29');
  setProg(defaultProg());
});

test('la ladera sube justo lo que anuncia la producción', () => {
  preparar('villarrio', ['sequia'], 1); G.alloc.cantera = [G.workers[0].id];
  const p = production().riesgo, r = G.res.riesgo; endTurn(); assert.equal(G.res.riesgo, r + p);
});
