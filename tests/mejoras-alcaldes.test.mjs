// T-19 (v13): mejoras propias de cada alcalde, caminos encadenados por una «pieza», maestras, oferta de
// 2 propias + 1 común, bombas rehechas, rayos sorteados antes del impacto y defecto nuevo del agricultor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco, listo, camino, CAMINOS, jugar } from './bots.mjs';
import { G, T, obsLevel, blancosTormenta, nSanos } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { ACTIONS, doAction, planObra } from '../js/acciones.js';
import { RESOLVE, damage, startImpact } from '../js/desastres.js';
import { riskFor } from '../js/riesgo.js';
import { PERKS, ofertaMejoras, caminoCompleto } from '../js/mejoras.js';
import { REFUGIO, familias, evacuarCasa } from '../js/casas.js';
import { BUILD } from '../data/casillas.js';
import { TEMPORADA } from '../data/balance.js';
import { TOWNS } from '../data/pueblos.js';
import { t } from '../js/i18n.js';

cargarTextosDeDisco();

const RICO = {dinero: 500, madera: 60, piedra: 60, comida: 60};
function preparar(alc = 'ingeniera', semilla = 2, town = 'villarrio') {
  newGame({town, alc, semilla});
  Object.assign(G.res, RICO);
  G.phase = 'prep';
}
const construir = (k, i) => { G.sel = k; const ok = doAction(i); G.sel = null; return ok; };
const dar = (...ids) => ids.forEach(id => PERKS.find(p => p.id === id && (!p.alc || p.alc === G.alc)).apply());

test('cada alcalde tiene dos caminos de 3 mejoras y una maestra por camino, todas con texto', () => {
  for (const [alc, caminos] of Object.entries(CAMINOS)) {
    for (const c of caminos) {
      const ps = PERKS.filter(p => p.alc === alc && p.camino === c);
      assert.equal(ps.filter(p => !p.maestra).length, 3, `${alc}/${c}: 3 mejoras`);
      assert.equal(ps.filter(p => p.maestra).length, 1, `${alc}/${c}: 1 maestra`);
      ps.forEach(p => { assert.ok(!t('mejoras.' + p.id + '.nombre').startsWith('mejoras.'), p.id); assert.ok(t('caminos.' + c) !== 'caminos.' + c, c); });
    }
  }
  const ids = PERKS.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'sin ids repetidos');
});

test('oferta: 2 propias + 1 común; la maestra sale siempre al completar su camino; el neutro sólo ve comunes', () => {
  for (let s = 1; s <= 30; s++) {
    preparar('tesorero', s);
    const o = ofertaMejoras();
    assert.equal(o.length, 3);
    assert.equal(o.filter(p => p.alc === 'tesorero').length, 2, 'dos propias');
    assert.equal(o.filter(p => !p.alc).length, 1, 'una común');
  }
  preparar('tesorero');
  assert.ok(!caminoCompleto('tesorero', 'caer'));
  dar('seguro', 'constructora', 'viviendas');
  assert.ok(caminoCompleto('tesorero', 'caer'));
  for (let k = 0; k < 10; k++) assert.ok(ofertaMejoras().some(p => p.id === 'fondo'), 'la maestra se ofrece siempre');
  preparar('neutro');
  assert.ok(ofertaMejoras().every(p => !p.alc), 'el alcalde neutro no tiene mejoras propias');
});

test('agricultor: desconfía del parte (un nivel menos de previsión, hasta 0) y nuevos campos convierte prados en granjas', () => {
  preparar('agricultor');
  assert.equal(obsLevel(), 0, 'sin observatorio ni radar, previsión muy baja');
  assert.ok(G.fc.pFav >= 50 && G.fc.pFav <= 70, 'parte de nivel 0');
  const prado = G.tiles.findIndex(x => x.t === 'P');
  assert.ok(!ACTIONS.campo.valid(T(prado), prado), 'sin la mejora no puede');
  dar('nuevosCampos');
  assert.ok(construir('campo', prado));
  assert.equal(T(prado).t, 'G');
  assert.equal(ACTIONS.granjaReforzada.cost().piedra, 0, 'reforzar ya no lleva piedra');
});

test('bombas de achique: salvan los 2 primeros edificios inundados de cada riada', () => {
  preparar('ingeniera');
  dar('bomba');
  const ctx = {dmg: 0, bombas: 2};
  const casas = G.tiles.map((x, i) => x.t === 'C' ? i : -1).filter(i => i >= 0).slice(0, 3);
  casas.forEach(i => damage(i, 'agua', ctx));
  assert.ok(!T(casas[0]).dmg && !T(casas[1]).dmg, 'las dos primeras, salvadas');
  assert.ok(T(casas[2]).dmg, 'la tercera se daña');
});

test('la tormenta alcanza justo los edificios sorteados de antemano (los que enseña el mapa fino)', () => {
  preparar('meteorologa', 5);
  G.tiles.forEach(x => { x.rayo = false; });
  const blancos = blancosTormenta(2);
  const antes = G.tiles.map(x => x.dmg);
  RESOLVE.tormenta(2, [], {dmg: 0});
  const danados = G.tiles.map((x, i) => !antes[i] && (x.dmg || x.t === 'U') ? i : -1).filter(i => i >= 0);
  danados.forEach(i => assert.ok(blancos.includes(i), `casilla ${i} dañada sin estar entre los blancos`));
  dar('redEstaciones', 'mapaFino', 'obraUrgente');
  preparar('meteorologa', 5); dar('mapaFino'); G.res.riesgo = 0; G.tiles.forEach(x => { x.rayo = false; });   // sin ladera ni pararrayos
  const r = riskFor(['tormenta'], 2), b = new Set(blancosTormenta(2));
  G.tiles.forEach((x, i) => { if (BUILD.has(x.t)) assert.equal(r[i] > 0, b.has(i), `mapa fino en ${i}`); });
});

test('ingeniera: cantería mayor abarata diques (nunca a 0), y el contrafuerte doble aguanta 2 golpes', () => {
  preparar('ingeniera');
  const antes = ACTIONS.dique.cost().piedra;
  dar('canteriaMayor');
  assert.equal(ACTIONS.dique.cost().piedra, Math.max(1, antes - 1));
  dar('contrafuerteDoble');
  const casa = G.tiles.findIndex(x => x.t === 'C');
  assert.ok(construir('contrafuerte', casa));
  damage(casa, 'rayo', {dmg: 0}); assert.ok(!T(casa).dmg && T(casa).contra, 'primer golpe: aguanta y sigue');
  damage(casa, 'rayo', {dmg: 0}); assert.ok(!T(casa).dmg && !T(casa).contra, 'segundo golpe: aguanta y se gasta');
  damage(casa, 'rayo', {dmg: 0}); assert.ok(T(casa).dmg, 'tercer golpe: se daña');
});

test('enfermera: cuidados en casa devuelve vecinos de las casas recién dañadas (hasta 2 por médica)', () => {
  preparar('enfermera', 3);
  dar('cuidados', 'hospitalCampana');
  G.fc.real = ['tormenta']; G.fc.I = 3;
  G.tiles.forEach(x => { x.rayo = false; x.contra = false; });
  const pop0 = G.res.pop;
  startImpact();
  const log = G.impact.events.map(e => e.text).join('\n');
  const nuevas = G.tiles.filter((x, i) => x.t === 'C' && x.dmg && familias(x) > 0 && !G.snapTiles[i].dmg).length;
  if (nuevas) assert.ok(/vuelven a contar/.test(log), 'el parte cuenta los cuidados');
  assert.ok(G.res.pop >= pop0 - nuevas * 1, 'con hospital y cuidados, una casa dañada cuesta como mucho 1 vecino');
});

test('los bots de cada camino juegan temporadas enteras con todos los alcaldes sin romperse', () => {
  for (const [alc, caminos] of Object.entries(CAMINOS)) for (const c of caminos) for (let s = 1; s <= 3; s++) {
    const r = jugar({town: 'errekalde', alc, semilla: s}, camino(c)(s));
    assert.ok(r.desastre >= 1 && r.desastre <= TEMPORADA);
  }
});

test('jefes: el último desastre es el jefe del pueblo, anunciado al 100 %, y sólo él trae sus efectos', async () => {
  const { JEFES } = await import('../data/jefes.js');
  const { jefe, jefeMod } = await import('../js/estado.js');
  const { newForecast } = await import('../js/partida.js');
  for (const town of Object.keys(JEFES)) for (let s = 1; s <= 5; s++) {
    newGame({town, alc: 'ingeniera', semilla: s});
    const j = jefe();
    assert.ok(j && JEFES[town].includes(j), `${town}: tiene jefe`);
    const propio = TOWNS[town].mod || {};   // v18: cada pueblo tiene los suyos toda la temporada
    assert.deepEqual(jefeMod(), propio, 'antes del último desastre no hay efectos de jefe');
    G.idx = TEMPORADA - 1; newForecast();
    assert.deepEqual(G.fc.real, j.types, 'el último desastre es el del jefe');
    assert.equal(G.fc.pFav, 100, 'anunciado: el parte acierta');
    assert.deepEqual(jefeMod(), {...propio, ...j.mod});
  }
  // la tormenta del jefe alcanza más edificios que una normal
  // (en Galerna, Arrieta, con más edificios que rayos: +5)
  let s = 1; newGame({town: 'arrieta', alc: 'ingeniera', semilla: s});
  while (G.jefe !== 'galerna') newGame({town: 'arrieta', alc: 'ingeniera', semilla: ++s});
  const edificios = G.tiles.filter(x => BUILD.has(x.t)).length;
  G.idx = TEMPORADA - 2; const normal = blancosTormenta(3).length;
  G.idx = TEMPORADA - 1; assert.equal(blancosTormenta(3).length, Math.min(edificios, normal + 5));
});
