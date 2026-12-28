// v16 (T-19 fase 3) · Regalo inicial, tratos y mejoras raras.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco, listo, jugar } from './bots.mjs';
import { G, T, setG, aytoIdx, tratoActivo, jefeMod, topeLadera, intensidadDe, obsOk } from '../js/estado.js';
import { newGame, newForecast } from '../js/partida.js';
import { ofrecerRegalo, elegirRegalo, hayTrato, responderTrato, evaluarTrato, darPremio } from '../js/tratos.js';
import { damage, startImpact, aguantePararrayos, RESOLVE } from '../js/desastres.js';
import { riskFor } from '../js/riesgo.js';
import { aRuinas } from '../js/casas.js';
import { toResult } from '../js/temporada.js';
import { ACTIONS } from '../js/acciones.js';
import { PERKS } from '../js/mejoras.js';
import { existe } from '../js/i18n.js';
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';
import { TEMPORADA, VECINOS_MINIMOS } from '../data/balance.js';
import { REGALOS, REGALOS_PRECIO, REGALO, TRATOS, RARAS, RARAS_TARDE, TARDE_DESDE, DANAN, TRATO_MOD, TIERRA_FIRME_TOPE } from '../data/tratos.js';

cargarTextosDeDisco();
const casas = () => G.tiles.map((x, i) => x.t === 'C' ? i : -1).filter(i => i >= 0);
const conTrato = (id, extra = {}) => { G.idx = 2; G.trato = {idx: 2, id, premio: 'cobre', ...extra}; };

test('textos: regalos, tratos y mejoras raras tienen los suyos', () => {
  for (const r of REGALOS) assert.ok(existe(`regalos.${r}.nombre`) && existe(`regalos.${r}.desc`), r);
  for (const r of REGALOS_PRECIO) assert.ok(existe(`regalos.${r}.precio`), r + ' dice su precio');
  for (const x of TRATOS) ['nombre', 'objetivo', 'texto'].forEach(k => assert.ok(existe(`tratos.${x}.${k}`), x + '.' + k));
  for (const p of RARAS) { assert.ok(existe(`mejoras.${p}.nombre`) && existe(`mejoras.${p}.desc`), p); assert.ok(!PERKS.some(q => q.id === p), p + ' sólo se consigue con un trato'); }
});

test('regalo: dos sencillos y uno con precio, con todos los alcaldes; cada uno hace lo que dice', () => {
  for (const {id: alc} of [...ALCALDES, {id: 'neutro'}]) for (let s = 1; s <= 25; s++) {
    newGame({town: 'villarrio', alc, semilla: s}); ofrecerRegalo();
    assert.equal(G.phase, 'regalo');
    assert.deepEqual(G.regalos.map(r => REGALOS_PRECIO.includes(r.id)), [false, false, true]);
    assert.notEqual(G.regalos[0].id, G.regalos[1].id);
    const antes = {...G.res}, gente = G.workers.length, r = G.regalos[2];
    elegirRegalo(2);
    assert.equal(G.phase, 'forecast');
    if (r.id === 'adelanto') { assert.ok(G.perks[r.mejora]); assert.ok(G.res.dinero !== antes.dinero); }
    if (r.id === 'observatorio') { assert.ok(obsOk()); assert.equal(G.res.dinero, antes.dinero - REGALO.observatorioDinero); }
    if (r.id === 'cuadrilla') { assert.equal(G.workers.length, gente + 2); assert.equal(G.res.comida, antes.comida - REGALO.cuadrillaComida); }
    if (r.id === 'almacen') { assert.equal(G.maxTurns, 2, 'un turno menos'); assert.equal(G.res.madera, antes.madera + REGALO.almacenMadera); }
  }
});

test('reto diario: mismos regalos y mismo plan de tratos para todos, y el calendario no cambia por ellos', () => {
  newGame({daily: '2026-12-25'}); const cal = JSON.stringify(G.schedule), plan = JSON.stringify(G.tratos); ofrecerRegalo(); const reg = JSON.stringify(G.regalos);
  newGame({daily: '2026-12-25'}); ofrecerRegalo();
  assert.equal(JSON.stringify(G.regalos), reg);
  elegirRegalo(0);
  assert.equal(JSON.stringify(G.schedule), cal); assert.equal(JSON.stringify(G.tratos), plan);
});

test('plan de tratos: 0, 1 o 2, del desastre 2 al 7, sólo si las dos opciones del parte pueden dañar edificios', () => {
  const dana = (ts) => ts.some(k => DANAN.includes(k)), cuantos = new Set();
  for (const town of Object.keys(TOWNS)) for (let s = 1; s <= 200; s++) {
    newGame({town, alc: 'ingeniera', semilla: s});
    cuantos.add(G.tratos.length);
    assert.equal(new Set(G.tratos.map(p => p.idx)).size, G.tratos.length);
    assert.equal(new Set(G.tratos.map(p => p.premio)).size, G.tratos.length);
    for (const p of G.tratos) {
      assert.ok(p.idx >= 1 && p.idx <= TEMPORADA - 2, 'ni en el primero ni en el jefe');
      assert.ok(dana(G.schedule[p.idx].types) && dana(G.schedule[p.idx].decoy));
      if (p.idx >= TARDE_DESDE && p.premio !== 'solera') assert.ok(RARAS_TARDE.includes(p.premio), 'un premio que sirva para el jefe');
      if (p.premio === 'solera') assert.equal(p.id, 'casa');
    }
  }
  assert.deepEqual([...cuantos].sort(), [0, 1, 2]);
});

test('trato: rechazarlo no cambia nada; aceptarlo refuerza ese desastre (también en el mapa de riesgo) y sólo ése', () => {
  let visto = false;
  for (let s = 1; s <= 60 && !visto; s++) {
    newGame({town: 'errekalde', alc: 'ingeniera', semilla: s});
    const p = G.tratos.find(x => x.id !== 'puesto'); if (!p) continue;
    G.idx = p.idx; if (!hayTrato()) continue;
    visto = true;
    const o = G.tratoOferta;
    responderTrato(false); assert.equal(tratoActivo(), null); assert.deepEqual(jefeMod(), {});
    G.tratoOferta = o; responderTrato(true);
    assert.ok(tratoActivo()); assert.deepEqual(jefeMod(), TRATO_MOD); assert.equal(G.phase, 'forecast');
    G.idx++; assert.equal(tratoActivo(), null); assert.deepEqual(G.idx === TEMPORADA - 1 ? {} : jefeMod(), {});
  }
  assert.ok(visto);
  newGame({town: 'errekalde', alc: 'ingeniera', semilla: 1}); G.idx = 2;
  const sin = riskFor(['tormenta'], 1).reduce((a, b) => a + b, 0); conTrato('rasguno');
  assert.ok(riskFor(['tormenta'], 1).reduce((a, b) => a + b, 0) > sin, 'más rayos en el mapa de riesgo');
});

test('trato «con lo puesto»: un turno menos y sin refuerzo; con un trato en marcha no hay ventana de calma', () => {
  newGame({town: 'villarrio', alc: 'meteorologa', semilla: 3}); G.idx = 2; newForecast(); const turnos = G.maxTurns;
  conTrato('puesto'); newForecast();
  assert.equal(G.maxTurns, turnos - 1); assert.deepEqual(jefeMod(), TOWNS.villarrio.mod);
  G.perks.ventanaCalma = true; const a = aytoIdx();
  assert.ok(!ACTIONS.ventanaCalma.valid(T(a), a)); G.trato = null; assert.ok(ACTIONS.ventanaCalma.valid(T(a), a));
});

test('objetivos: cada trato mira lo suyo, y el premio llega una sola vez', () => {
  const prueba = (id, golpeadas, perdidos, esperado, extra) => {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla: 2}); conTrato(id, extra);
    evaluarTrato(new Set(golpeadas), perdidos, []); assert.equal(G.trato.ok, esperado, `${id} ${golpeadas} ${perdidos}`);
    darPremio(); assert.equal(!!G.perks.cobre, esperado); const n = G.chosen.length; darPremio(); assert.equal(G.chosen.length, n);
  };
  prueba('casa', [5], 2, true, {casa: 9}); prueba('casa', [9], 0, false, {casa: 9});
  prueba('ayuntamiento', [9], 0, true, {casa: 24}); prueba('ayuntamiento', [24], 0, false, {casa: 24});
  prueba('rasguno', [9], 2, true); prueba('rasguno', [9, 10], 0, false);
  prueba('salvo', [9, 10, 11], 0, true); prueba('salvo', [9], 2, false);
  prueba('puesto', [9, 10], 2, true); prueba('puesto', [9, 10, 11], 0, false);
});

test('una casa evacuada que se daña no cumple el trato de la casa', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 2});
  const c = casas()[0], ctx = {dmg: 0}; T(c).evac = true;
  damage(c, 'rayo', ctx); assert.ok(ctx.golpeadas.has(c));
});

test('mejoras raras: hacen lo que dicen', () => {
  const nueva = () => { newGame({town: 'altuzarra', alc: 'ingeniera', semilla: 4}); G.idx = 3; };
  nueva(); G.perks.cobre = true; assert.equal(aguantePararrayos(), Infinity);
  G.tiles.forEach(x => { if (x.t === 'C') x.rayo = true; }); const n = G.tiles.filter(x => x.rayo).length;
  RESOLVE.tormenta(3, [], {dmg: 0}); assert.equal(G.tiles.filter(x => x.rayo).length, n, 'ninguno se quema');

  nueva(); G.perks.tierraFirme = true; assert.equal(topeLadera(), TIERRA_FIRME_TOPE);

  nueva(); G.perks.escarmentados = true; assert.equal(intensidadDe('alud', 3), 3);
  G.stats.hist.push({types: ['alud']}); assert.equal(intensidadDe('alud', 3), 1); assert.equal(intensidadDe('riada', 3), 3);
  G.idx = TEMPORADA - 1; assert.equal(intensidadDe('alud', 3), 3, 'el jefe, no');

  nueva(); const c = casas()[0]; T(c).solera = true; const ctx = {dmg: 0};
  damage(c, 'rayo', ctx); assert.ok(!T(c).dmg); damage(c, 'rayo', ctx); assert.ok(T(c).dmg, 'sólo el primer golpe');
  T(c).dmg = false; damage(c, 'rayo', {dmg: 0}); assert.ok(!T(c).dmg, 'y otra vez en el desastre siguiente');

  nueva(); G.perks.hombro = true; G.hombro = null; const [a, b] = casas();
  T(a).dmg = T(b).dmg = true; aRuinas(a, []); aRuinas(a, []); aRuinas(b, []);
  assert.equal(T(a).t, 'C'); assert.ok(T(a).dmg); assert.equal(T(b).t, 'U');

  nueva(); newForecast(); const turnos = G.maxTurns; G.perks.campana = true; G.idx = TEMPORADA - 1; const m = G.res.madera; newForecast();
  assert.equal(G.maxTurns, turnos + 1); assert.equal(G.res.madera, m + 6); newForecast(); assert.equal(G.res.madera, m + 6, 'los materiales, una vez');

  nueva(); G.perks.trueque = true; G.fc.real = ['sequia']; G.res.comida = 60; G.res.riesgo = 0; const mad = G.res.madera; startImpact();
  assert.equal(G.res.madera, mad + Math.floor(G.res.comida / 10));

  nueva(); G.perks.noSeRinde = true; G.fc.real = ['sequia']; G.res.riesgo = 0; startImpact(); G.res.pop = 20; G.res.moral = 50; toResult();
  assert.ok(!G.lost); assert.equal(G.res.pop, VECINOS_MINIMOS); assert.equal(G.res.moral, 35);
  G.res.pop = 20; toResult(); assert.ok(G.lost, 'sólo una vez');
});

test('equilibrio de los tratos: ni regalo ni imposible (se cumplen entre el 35 y el 65 %) y aceptarlos es una apuesta justa', () => {
  let ok = 0, total = 0, siempre = 0, nunca = 0, partidas = 0;
  for (const town of Object.keys(TOWNS)) for (const {id: alc} of ALCALDES) for (let s = 1; s <= 40; s++) {
    const a = jugar({town, alc, semilla: s}, listo(s, {tratos: 'siempre'})), b = jugar({town, alc, semilla: s}, listo(s, {tratos: 'nunca'}));
    total += a.tratos.length; ok += a.tratos.filter(x => x.ok).length; siempre += a.ganada; nunca += b.ganada; partidas++;
  }
  const pct = 100 * ok / total, dif = 100 * (siempre - nunca) / partidas;
  assert.ok(pct >= 35 && pct <= 65, `se cumplen el ${pct.toFixed(0)} %`);
  assert.ok(Math.abs(dif) <= 6, `aceptar siempre cambia las victorias ${dif.toFixed(1)} puntos`);
  setG(null);
});
