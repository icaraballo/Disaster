// v19 · T-26: Paz social ya no salva de perder, verbena del Mercado fijo, tres jefes más duros y la costa y la montaña
// con más carácter (tercera fila de agua y aludes que alcanzan dos edificios).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { TEMPORADA, PAZ_SOCIAL_MORAL, VERBENA_PREP } from '../data/balance.js';
import { BUILD } from '../data/casillas.js';
import { t } from '../js/i18n.js';
import { G, T, setG, jefeMod } from '../js/estado.js';
import { inyectarAzar, mulberry32 } from '../js/azar.js';
import { newGame, newForecast } from '../js/partida.js';
import { production, moralRecaudar } from '../js/turnos.js';
import { ACTIONS, planObra, doAction } from '../js/acciones.js';
import { startImpact, RESOLVE, propagarFuego, modFuego } from '../js/desastres.js';
import { toResult } from '../js/temporada.js';
import { riskFor, tileRisks } from '../js/riesgo.js';
import { render, UI } from '../js/ui/vista.js';

cargarTextosDeDisco();
const app = {_h: '', set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }};
globalThis.document = {getElementById: () => app};
const pinta = (tab) => { UI.screen = 'game'; UI.tab = tab; render(); return app.innerHTML; };
const nueva = (town, alc, semilla = 4) => {
  newGame({town, alc, semilla}); G.phase = 'prep';
  Object.assign(G.res, {dinero: 200, madera: 30, piedra: 30, comida: 60, moral: 50});
};
const ayto = () => G.tiles.findIndex(x => x.t === 'A');
const conJefe = (town, id) => {
  let s = 1; do { newGame({town, alc: 'ingeniera', semilla: s++}); } while (G.jefe !== id);
  G.idx = TEMPORADA - 1; newForecast(); G.res.riesgo = 0;
};
// Lo que dice el mapa de riesgo contra lo que pasa en n impactos.
function compara(nombre, tope, n = 1500) {
  const foto = JSON.stringify(G), r = riskFor(G.fc.real, G.fc.I), c = new Array(56).fill(0);
  for (let s = 1; s <= n; s++) {
    setG(JSON.parse(foto)); inyectarAzar(mulberry32(s), mulberry32(s * 7919 + 3)); startImpact();
    G.tiles.forEach((x, i) => { const a = G.snapTiles[i]; if (BUILD.has(a.t) && (x.dmg !== a.dmg || x.t !== a.t)) c[i]++; });
  }
  setG(JSON.parse(foto));
  const peor = Math.max(...r.map((p, i) => BUILD.has(T(i).t) ? Math.abs(p - c[i] / n) : 0));
  assert.ok(peor < tope, `${nombre}: diferencia máxima ${(100 * peor).toFixed(1)} puntos`);
}

test('Paz social: recaudar quita la mitad, y la tarjeta de Producir lo dice', () => {
  nueva('villarrio', 'tesorero');
  const p = G.workers.find(w => w.of !== 'comerciante'); G.alloc.recaudar = [p.id];
  assert.equal(production().moral, -4); assert.equal(moralRecaudar('comerciante'), 2);
  assert.ok(pinta('producir').includes('−4 moral'));
  G.perks.pazSocial = true;
  assert.equal(production().moral, -2); assert.equal(moralRecaudar('comerciante'), 1);
  const h = pinta('producir'); assert.ok(h.includes('−2 moral') && !h.includes('−4 moral'));
});

test('Paz social: da moral al empezar la preparación, pero no salva de perder con la moral a 0', () => {
  nueva('villarrio', 'tesorero'); G.perks.pazSocial = true; newForecast();
  assert.equal(G.res.moral, 50 + PAZ_SOCIAL_MORAL);
  G.res.moral = 99; newForecast(); assert.equal(G.res.moral, 100);
  Object.assign(G.res, {moral: 1, comida: 0}); G.fc.real = ['plaga']; startImpact();
  assert.equal(G.res.moral, 0); toResult(); assert.equal(G.lost, t('fin.moral'));
});

test('verbena: sólo con Mercado fijo, una por preparación, sin gente y nunca a mitad de precio', () => {
  nueva('villarrio', 'tesorero'); const a = ayto();
  assert.ok(!ACTIONS.verbena.valid(T(a), a)); assert.ok(!pinta('obras').includes('data-act="verbena"'));
  G.perks.mercadoFijo = true; assert.ok(pinta('obras').includes('data-act="verbena"'));
  G.obraUrgente = true; assert.equal(planObra('verbena').coste.dinero, VERBENA_PREP.dinero); G.obraUrgente = false;
  G.sel = 'verbena'; assert.ok(pinta('obras').includes('+' + VERBENA_PREP.moral + ' de moral')); assert.ok(doAction(a));
  assert.equal(G.res.moral, 50 + VERBENA_PREP.moral); assert.equal(G.res.dinero, 200 - VERBENA_PREP.dinero);
  assert.equal(G.busy.length, 0);
  assert.ok(!ACTIONS.verbena.valid(T(a), a)); newForecast(); assert.ok(ACTIONS.verbena.valid(T(a), a));
  T(a).dmg = true; assert.ok(!ACTIONS.verbena.valid(T(a), a));
  assert.ok(t('mejoras.mercadoFijo.desc').includes(`${VERBENA_PREP.dinero} de dinero: +${VERBENA_PREP.moral} de moral`));
});

test('el gran alud alcanza dos edificios por columna, nunca tres, y el mapa de riesgo lo dice', () => {
  conJefe('altuzarra', 'granAlud'); G.tiles.forEach(x => { x.muro = false; if (x.t === 'B') x.t = 'P'; });
  const c = G.NIEVE[0] % 7, col = [2, 3, 4, 5].map(f => f * 7 + c); col.forEach(i => { T(i).t = 'O'; });
  const r = riskFor(['alud'], 3); assert.deepEqual(col.map(i => r[i]).slice(0, 2), [1, 1]);
  assert.ok(tileRisks(col[1]).some(x => x[1] === t('riesgos.aludDosSiempre')));
  RESOLVE.alud(3, [], {dmg: 0}); assert.deepEqual(col.map(i => !!T(i).dmg), [true, true, false, false]);
});

test('Mar de fondo trae también el río, y Verano negro extiende más el fuego', () => {
  conJefe('arrieta', 'marDeFondo'); assert.deepEqual(G.fc.real, ['temporal', 'riada']);
  conJefe('villarrio', 'veranoNegro'); assert.ok(jefeMod().fuego > 0);
  const con = modFuego(true); G.idx = 0; assert.ok(con > modFuego(true));
  const arde = new Array(56).fill(1), quema = () => propagarFuego([0], arde, () => 0).burned.size;
  const normal = quema(); G.idx = TEMPORADA - 1; assert.ok(quema() > normal);
});

test('el mapa de riesgo dice lo que pasa con los jefes y los pueblos de la v19', () => {
  conJefe('villarrio', 'veranoNegro'); compara('verano negro', 0.07);
  conJefe('arrieta', 'marDeFondo'); compara('mar de fondo', 0.08);
  conJefe('altuzarra', 'granAlud'); compara('gran alud', 0.06);
  for (const [town, tipo] of [['arrieta', 'temporal'], ['arrieta', 'riada'], ['altuzarra', 'alud']]) {
    nueva(town, 'ingeniera'); G.res.riesgo = 0; Object.assign(G.fc, {real: [tipo], I: 3}); compara(tipo + ' en ' + town, 0.06);
  }
});

test('la ficha avisa de la tercera fila sólo donde el agua puede llegar', () => {
  const avisa = (i) => tileRisks(i).some(x => x[1] === t('riesgos.terceraFila'));
  nueva('villarrio', 'ingeniera'); assert.ok(!G.tiles.some((x, i) => avisa(i)), 'en Villarrío no llega tan lejos');
  nueva('arrieta', 'ingeniera');
  G.tiles.forEach((x, i) => { if (x.t === 'P') x.t = 'O'; });   // edificios en todos los prados: alguno cae en tercera fila
  const tres = G.tiles.map((x, i) => i).filter(avisa); assert.ok(tres.length > 0);
  const r = (() => { G.res.riesgo = 0; return riskFor(['riada', 'temporal'], 3); })();
  assert.ok(tres.some(i => r[i] > 0), 'y el mapa de riesgo lo cuenta');
});
