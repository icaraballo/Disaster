// T-20 · Saneamiento: un test por cada bug corregido (DB-02 a DB-10, ver DS-Bugs-Corregidos-Sin-Verificar).
//
// Mapa de Villarrío (índice = fila * 7 + columna):
//   fila 0: B B B L L P P (0-6)     fila 1: B B L L P P P (7-13)     fila 2: B L P C C P R (14-20)
//   fila 3: P P C A C R R (21-27)   fila 4: P C C C R R P (28-34)    fila 5: P P C R R P G (35-41)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { mulberry32, inyectarAzar } from '../js/azar.js';
import { G, T, computeGeo, healthy, ofName } from '../js/estado.js';
import { TALAR_BOSQUE, TALAR_QUEMADO } from '../data/balance.js';
import { newGame } from '../js/partida.js';
import { changeJob, production } from '../js/turnos.js';
import { startImpact } from '../js/desastres.js';
import { riskFor } from '../js/riesgo.js';
import { aRuinas, terraplen, evacuarCasa, plazasUsadas, plazasRefugio, REFUGIO, RUINAS } from '../js/casas.js';
import { t } from '../js/i18n.js';

cargarTextosDeDisco();

const RICO = {dinero: 500, madera: 60, piedra: 60, comida: 60};
function nueva(town = 'villarrio', ri = 0.99) {
  newGame({town, alc: 'ingeniera', semilla: 1});
  Object.assign(G.res, RICO);
  inyectarAzar(mulberry32(1), () => ri);
  G.phase = 'prep';
}
const desastre = (types) => { G.fc.real = types; G.fc.I = 2; };

test('DB-02: una familia que pierde su casa no entra en un refugio lleno', () => {
  nueva();
  T(21).t = REFUGIO;
  [18, 23, 25].forEach(i => evacuarCasa(i));                // refugio 3/3
  [29, 30, 31, 37].forEach(i => { T(i).dmg = true; });       // el resto de casas, dañadas
  assert.equal(plazasUsadas(), plazasRefugio());
  aRuinas(17, []);
  assert.ok(plazasUsadas() <= plazasRefugio(), `refugio ${plazasUsadas()} de ${plazasRefugio()}`);
});

test('DB-03: sin bosques no se puede talar ni sale madera; de los quemados, algo de leña (v18)', () => {
  nueva();
  G.tiles.forEach(x => { if (x.t === 'B') x.t = 'Q'; });
  changeJob('talar', 1); assert.equal(G.alloc.talar.length, 1);
  G.alloc.talar = [G.workers.find(w => w.of === 'peon').id]; assert.equal(production().madera, TALAR_QUEMADO); assert.ok(TALAR_QUEMADO < TALAR_BOSQUE);
  G.alloc.talar = []; G.tiles.forEach(x => { if (x.t === 'Q') x.t = 'X'; });
  changeJob('talar', 1);
  assert.equal(G.alloc.talar.length, 0);
  G.alloc.talar.push(G.workers[0].id);                       // aunque alguien estuviera ya talando
  assert.equal(production().madera, 0);
  assert.equal(production().riesgo, 0);
});

test('DB-04: la lista de la ladera incluye los prados de debajo y no cambia al recargar', () => {
  nueva();
  assert.ok(G.SLIDE.includes(11), 'el prado 11, bajo la ladera, también cuenta');
  const antes = [...G.SLIDE].sort((a, b) => a - b);
  T(11).t = REFUGIO; T(17).t = RUINAS;
  computeGeo();                                              // lo que hace continuarPartida()
  assert.deepEqual([...G.SLIDE].sort((a, b) => a - b), antes);
});

test('DB-05: el mapa de riesgo cuenta el fuego sin bosques, el dique barato y riada + temporal con sacos', () => {
  nueva();
  G.tiles.forEach(x => { if (x.t === 'B') x.t = 'Q'; });
  assert.ok(riskFor(['incendio'], 2).some(p => p > 0), 'sin bosques el fuego empieza en los prados');

  nueva();
  T(26).dique = true;                                        // tramo junto a la casa 25
  const normal = riskFor(['riada'], 1)[25];
  T(26).cheap = true;
  const barato = riskFor(['riada'], 1)[25];
  assert.ok(barato > normal, 'el dique barato puede ceder');

  nueva('arrieta');
  T(47).sacos = true;                                        // casa junto al río (46) y al mar (48)
  assert.equal(riskFor(['riada'], 2)[47], 0);
  assert.ok(riskFor(['riada', 'temporal'], 2)[47] > 0, 'con los dos golpes de agua, los sacos no bastan');
});

test('DB-07: el dique barato sigue pudiendo ceder en los desastres siguientes', () => {
  nueva();
  T(20).dique = true; T(20).cheap = true;
  desastre(['plaga']);
  startImpact();
  assert.equal(T(20).cheap, true);
});

test('DB-08: el pararrayos cae con la casa (ruinas y terraplén)', () => {
  nueva();
  T(17).rayo = true; T(17).dmg = true;
  aRuinas(17, []);
  assert.equal(T(17).rayo, false);
  T(25).t = RUINAS; T(25).rayo = true;
  terraplen(25);
  assert.equal(T(25).rayo, false);
});

test('DB-09: los textos dicen lo que pasa', () => {
  assert.ok(t('log.consume', {n: 7, moral: 5}).includes('+5 moral'));
  assert.ok(!t('acciones.reconstruir.desc').startsWith('Toca un solar para hacer una casa nueva. Queda vacía'));
  assert.ok(t('eventos.miedo.irse.d', {nombre: 'Ane'}).includes('1 vecino'));
});

test('DB-10: quien llega herido al desastre no protege y se cura al acabar', () => {
  nueva();
  const b = G.workers.find(w => w.of === 'bombero');
  b.inj = 1;
  desastre(['incendio']);
  startImpact();
  const aviso = t('log.bombero', {nombre: b.name, oficio: ofName(b)});
  assert.ok(!G.impact.events.some(e => e.text === aviso), 'el bombero herido no actúa');
  if (!b.gone) assert.equal(b.inj, 0, 'al acabar el impacto se cura');
  assert.equal(healthy('bombero'), !b.gone);
});

test('DB-11: una opción doble en el parte ya no delata cuál es el desastre real', () => {
  let unaDoble = 0, dobleEsSenuelo = 0;
  for (let semilla = 1; semilla <= 400; semilla++) {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla});
    G.schedule.forEach((s, i) => {
      if (i < 4) assert.equal(s.decoy.length, 1, 'antes del desastre 5 no hay dobles');
      // (v13: el desastre 8 es el jefe, anunciado: no tiene señuelo)
      if (i === 7) assert.deepEqual(s.decoy, s.types, 'el jefe no tiene señuelo');
      if (i >= 4 && i < 7 && (s.decoy.length === 2) !== (s.types.length === 2)) { unaDoble++; if (s.decoy.length === 2) dobleEsSenuelo++; }
    });
  }
  // con el real doble al 40 % y el señuelo doble al 40 %, la opción doble es el señuelo la mitad de las veces
  const p = dobleEsSenuelo / unaDoble;
  assert.ok(p > 0.35 && p < 0.65, `la opción doble es el señuelo el ${(100 * p).toFixed(0)} % de las veces`);
});
