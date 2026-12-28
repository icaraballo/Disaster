// v18 · Puntos 4 a 8 de la auditoría: el parte no se descifra, la ladera pesa menos y el peligro propio más, la
// meteoróloga gana con saber, sequías, olas, plagas y heridos cuentan, y lo que no compensaba tiene un motivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { TEMPORADA, HERIDO_DINERO, HERIDO_MORAL, ENCARGO_PIEDRA, EVAC_RAPIDA_EXTRA, SILOS_COMIDA, SILOS_TOPE, REPOBLAR_BOSQUES, VOLUNTARIOS_LADERA } from '../data/balance.js';
import { BUILD } from '../data/casillas.js';
import { t } from '../js/i18n.js';
import { G, T, setG, obsLevel } from '../js/estado.js';
import { inyectarAzar, mulberry32 } from '../js/azar.js';
import { newGame, newForecast, afinarPrevision, desastresVistos } from '../js/partida.js';
import { endTurn } from '../js/turnos.js';
import { ACTIONS, planObra, doAction } from '../js/acciones.js';
import { startImpact, RESOLVE, elegirFocos, nFocos, avisados, vecinosCasaDanada } from '../js/desastres.js';
import { riskFor, riesgoLadera, tileRisks } from '../js/riesgo.js';
import { PERKS } from '../js/mejoras.js';
import { plazasRefugio, plazasUsadas, REFUGIO, familias } from '../js/casas.js';
import { render, UI } from '../js/ui/vista.js';

cargarTextosDeDisco();
const app = {_h: '', set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }};
globalThis.document = {getElementById: () => app};
const pinta = () => { UI.screen = 'game'; render(); return app.innerHTML; };
const nueva = (town = 'villarrio', alc = 'ingeniera', semilla = 4) => {
  newGame({town, alc, semilla}); G.phase = 'prep'; Object.assign(G.res, {dinero: 200, madera: 30, piedra: 30, comida: 60, moral: 70});
};
const ayto = () => G.tiles.findIndex(x => x.t === 'A');
const prado = () => G.tiles.findIndex(x => x.t === 'P');
const hacer = (k, i) => { G.sel = k; const ok = doAction(i); G.sel = null; return ok; };
const dar = (id) => PERKS.find(p => p.id === id).apply();
const impacto = (tipos, I = 1) => { G.fc.real = tipos; G.fc.I = I; startImpact(); return G.impact.events.map(e => e.text).join(' | '); };
const suma = (a) => a.reduce((x, y) => x + y, 0);

// ---------- 4. el parte ----------
test('el parte acierta lo que dice, mire uno la pista que mire (cambios, memoria, dobles, lo habitual)', () => {
  const g = {}; let cambios = 0, tot = 0;
  const add = (k, p, ok) => { const o = g[k] ||= [0, 0, 0]; o[0]++; o[1] += p; if (ok) o[2]++; };
  for (const town of Object.keys(TOWNS)) for (let s = 1; s <= 900; s++) {
    newGame({town, alc: 'ingeniera', semilla: 'p' + s});
    for (let i = 0; i < TEMPORADA - 1; i++) {
      G.idx = i; const S = G.schedule[i], v = desastresVistos(), con = (x) => x.some(k => v.has(k));
      newForecast(); let cambio = false;
      for (let turno = 2; turno <= 3; turno++) { G.turn = turno; afinarPrevision(); if (G.fc.vuelco) cambio = true; }
      const f = G.fc, fav = f.acierta ? S.types : S.decoy, otra = f.acierta ? S.decoy : S.types;
      const peso = (x) => Math.min(...x.map(k => TOWNS[town].pool[k]));
      tot++; if (cambio) cambios++;
      add(cambio ? 'cambió' : 'no cambió', f.pFav, f.acierta);
      add('conocida ' + con(fav) + ' ' + con(otra), f.pFav, f.acierta);
      add('dobles ' + fav.length + ' ' + otra.length, f.pFav, f.acierta);
      add('habitual ' + Math.sign(peso(fav) - peso(otra)), f.pFav, f.acierta);
      G.stats.hist.push({types: S.types.slice()});
    }
  }
  for (const [k, [n, p, a]] of Object.entries(g)) assert.ok(Math.abs(p / n - 100 * a / n) < 4, `${k} (${n}): dice ${(p / n).toFixed(1)} y acierta ${(100 * a / n).toFixed(1)}`);
  assert.ok(cambios / tot > 0.15 && cambios / tot < 0.4, 'cambia de favorito a veces: ' + (100 * cambios / tot).toFixed(0) + ' %');
});

test('ninguna opción del parte es imposible: la falsa tampoco repite el desastre anterior', () => {
  for (const town of Object.keys(TOWNS)) for (let s = 1; s <= 200; s++) {
    newGame({town, alc: 'ingeniera', semilla: s});
    for (let i = 1; i < TEMPORADA - 1; i++) {
      const a = G.schedule[i - 1].types, d = G.schedule[i].decoy, r = G.schedule[i].types;
      if (d.length === 1) assert.ok(!a.includes(d[0]), `${town} ${s} ${i}: ${d} tras ${a}`);
      assert.notEqual(d.slice().sort().join(), r.slice().sort().join());
    }
  }
});

test('la meteoróloga ve las dos opciones del siguiente, no cuál es la buena', () => {
  nueva('villarrio', 'meteorologa'); G.phase = 'forecast';
  const s = G.schedule[1], h = pinta().toLowerCase();
  assert.match(h, /ve lo que puede venir después/);
  for (const k of [...s.types, ...s.decoy]) assert.ok(h.includes(t('desastres.' + k + '.nombre').toLowerCase()), k);
  G.idx = TEMPORADA - 2; assert.ok(pinta().includes('después:</b> ' + t('jefes.' + G.jefe + '.nombre')));
});

// ---------- 5. ladera, Repoblación y peligro propio ----------
test('el mapa de riesgo sigue diciendo lo que pasa con el peligro propio de cada pueblo', () => {
  const casos = [['villarrio', ['riada']], ['arrieta', ['temporal']], ['altuzarra', ['alud']], ['errekalde', ['riada']], ['villarrio', ['incendio']], ['altuzarra', ['incendio']]];
  for (const [town, tipos] of casos) for (const pocos of [false, true]) {
    nueva(town); G.fc.real = tipos; G.fc.I = 2;
    if (pocos) G.tiles.filter(x => x.t === 'B').slice(1).forEach(x => { x.t = 'Q'; });
    G.tiles.find(x => x.t === 'C').sacos = true;
    const dice = riskFor(tipos, 2), foto = JSON.stringify(G), antes = JSON.parse(foto).tiles, n = antes.map(() => 0), M = 1200;
    for (let k = 0; k < M; k++) {
      setG(JSON.parse(foto)); inyectarAzar(mulberry32(k), mulberry32(k * 104729 + 7)); startImpact();
      G.tiles.forEach((x, i) => { if (BUILD.has(antes[i].t) && (x.dmg || x.t !== antes[i].t)) n[i]++; });
    }
    antes.forEach((x, i) => { if (BUILD.has(x.t)) assert.ok(Math.abs(dice[i] - n[i] / M) < 0.06, `${town} ${tipos} ${pocos} casilla ${i}: dice ${dice[i].toFixed(2)} y pasa ${(n[i] / M).toFixed(2)}`); });
  }
});

test('los sacos cortan el agua que iba a la segunda fila, y la ficha avisa', () => {
  nueva(); assert.ok(tileRisks(24).some(r => /segunda fila/.test(r[1])), 'el ayuntamiento está detrás de la casa 25');
  const rio = TOWNS.villarrio.river; TOWNS.villarrio.river = [26];   // sólo el tramo de delante
  inyectarAzar(mulberry32(1), () => 0); T(25).sacos = true;
  RESOLVE.riada(3, [], {dmg: 0}); assert.ok(!T(24).dmg && !T(25).dmg, 'los sacos la cortan');
  RESOLVE.riada(3, [], {dmg: 0}); assert.ok(T(24).dmg && T(25).dmg, 'gastados los sacos, llega a las dos');
  TOWNS.villarrio.river = rio;
});

test('focos: cada bosque es uno y, si faltan, sólo prende en prados la mitad de los que faltan', () => {
  nueva(); const id = (l) => l, n = nFocos(3), bosques = G.tiles.filter(x => x.t === 'B').length;
  assert.equal(elegirFocos(3, id).filter(i => T(i).t === 'B').length, Math.min(n, bosques));
  G.tiles.forEach(x => { if (x.t === 'B') x.t = 'Q'; }); assert.equal(elegirFocos(3, id).length, Math.floor(n / 2));
  dar('reforestar'); assert.equal(G.tiles.filter(x => x.t === 'B').length, REPOBLAR_BOSQUES);
});

test('la dificultad crece: un incendio del final tiene más del doble de focos que uno del principio', () => {
  for (const k of Object.keys(TOWNS)) { nueva(k); assert.ok(nFocos(3) >= 2 * nFocos(1), k); }
});

test('un deslizamiento daña como mucho un edificio', () => {
  for (let s = 1; s <= 40; s++) { nueva('villarrio', 'ingeniera', s); G.res.riesgo = 95; impacto(['tormenta'], 3); assert.ok((G.stats.cause.tierra || 0) <= 1); }
  nueva(); G.res.riesgo = 95; assert.ok(riesgoLadera(['riada'], 3) <= 1);
});

// ---------- 6. la meteoróloga ----------
test('sondeo: deja a mitad las obras de ese turno; con Obra urgente, las de toda la preparación; también con el jefe', () => {
  nueva('villarrio', 'meteorologa'); const antes = ACTIONS.muro.cost().piedra;
  assert.ok(hacer('sondeo', ayto())); assert.ok(planObra('muro').coste.piedra <= Math.floor(antes / 2));
  assert.equal(planObra('encargo').coste.dinero, ACTIONS.encargo.cost().dinero, 'el encargo no es una obra');
  endTurn(); assert.equal(G.obraUrgente, false);
  nueva('villarrio', 'meteorologa'); dar('obraUrgente'); hacer('sondeo', ayto());
  endTurn(); assert.equal(G.obraUrgente, true); endTurn(); assert.equal(G.obraUrgente, true);
  newForecast(); assert.equal(G.obraUrgente, false, 'el siguiente desastre pide otro sondeo');
  G.idx = TEMPORADA - 1; newForecast(); G.phase = 'prep'; assert.ok(ACTIONS.sondeo.valid(T(ayto()), ayto()));
});

// ---------- 7. sequía, ola, plaga y heridos ----------
test('sequía, ola y plaga ya no suben la moral', () => {
  for (const k of ['sequia', 'ola', 'plaga']) {
    nueva(); const m = G.res.moral, ev = impacto([k], 2);
    assert.ok(G.res.moral < m, `${k}: ${m} → ${G.res.moral}`); assert.ok(!/respira aliviado/.test(ev));
  }
  nueva('altuzarra'); G.tiles.forEach(x => { if (x.t === 'L') x.muro = true; if (x.t === 'S') x.muro = true; }); G.res.riesgo = 0;
  const ev = impacto(['alud'], 1); if (!G.lastDmg) assert.match(ev, /respira aliviado/);
});

test('curar a los heridos cuesta dinero y, si no llega, moral', () => {
  const sinMedico = () => { nueva(); G.workers.forEach(w => { if (w.of === 'medico') w.gone = true; }); };
  sinMedico(); const d = G.res.dinero; let ev = impacto(['ola'], 2); const n = G.res.heridos; assert.ok(n > 1);
  assert.equal(G.res.dinero, d - n * HERIDO_DINERO); assert.ok(ev.includes('Curar a ' + n + ' heridos'));
  sinMedico(); G.res.dinero = HERIDO_DINERO; ev = impacto(['ola'], 2);
  assert.equal(G.res.dinero, 0); assert.ok(ev.includes('−' + (n - 1) * HERIDO_MORAL + ' de moral'));
});

// ---------- 8. lo que no compensaba ----------
test('observatorio y radar: el pueblo avisado pierde un vecino menos por casa dañada', () => {
  nueva(); G.fc.acierta = true; assert.equal(avisados(), false);
  T(prado()).t = 'O'; assert.equal(avisados(), true); G.fc.acierta = false; assert.equal(avisados(), false, 'si el parte falla, no');
  dar('radar'); assert.equal(avisados(), true, 'con radar, siempre'); assert.equal(PERKS.find(p => p.id === 'radar').ok(), false);
  assert.equal(vecinosCasaDanada(), 2); assert.equal(vecinosCasaDanada(true), 1);
  G.perks.hospitalCampana = true; assert.equal(vecinosCasaDanada(true), 0, 'con el hospital de campaña, nadie');
  let visto = false;   // en el impacto, cada casa dañada se lleva 1
  for (let s = 1; s <= 30 && !visto; s++) {
    nueva('villarrio', 'ingeniera', s); dar('radar'); G.res.riesgo = 0; const p = G.res.pop; impacto(['tormenta'], 2);
    const casas = G.tiles.filter(x => x.t === 'C' && x.dmg).length; if (casas) { visto = true; assert.equal(p - G.res.pop, casas); }
  }
  assert.ok(visto);
});

test('el agricultor sólo desconfía del parte si no hay observatorio', () => {
  nueva('villarrio', 'agricultor'); assert.equal(obsLevel(), 0); T(prado()).t = 'O'; assert.equal(obsLevel(), 2);
});

test('aljibe: con sequía la tierra no se queda seca', () => {
  nueva(); impacto(['sequia'], 1); assert.equal(G.dry, true);
  nueva(); T(prado()).t = 'W'; const ev = impacto(['sequia'], 1);
  assert.equal(G.dry, false); assert.match(ev, /no se queda seca/); assert.ok(!/La tierra queda seca/.test(ev));
  nueva(); T(48).t = 'W'; T(48).dmg = true; const seco = suma(riskFor(['sequia', 'incendio'], 3)); T(48).dmg = false;
  assert.ok(suma(riskFor(['sequia', 'incendio'], 3)) < seco, 'y el mapa de riesgo lo cuenta');
});

test('encargar piedra: sin gente, cada vez más caro y a mitad con el mercado fijo', () => {
  nueva(); const p = G.res.piedra, c1 = planObra('encargo').coste.dinero;
  assert.ok(hacer('encargo', ayto())); assert.equal(G.res.piedra, p + ENCARGO_PIEDRA); assert.equal(G.busy.length, 0);
  assert.ok(planObra('encargo').coste.dinero > c1); newForecast(); assert.equal(planObra('encargo').coste.dinero, c1);
  G.perks.mercadoFijo = true; assert.equal(planObra('encargo').coste.dinero, c1 / 2);
  T(ayto()).dmg = true; assert.ok(!ACTIONS.encargo.valid(T(ayto())));
});

test('evacuación rápida: caben familias de más, y no se quedan fuera por eso', () => {
  nueva('villarrio', 'enfermera'); T(prado()).t = REFUGIO;
  for (let k = 0; k < 12; k++) { const i = G.tiles.findIndex((x, j) => ACTIONS.evacuacionRapida.valid(x, j)); if (i < 0) break; hacer('evacuacionRapida', i); G.res.dinero = 100; }
  assert.equal(plazasUsadas(), Math.min(plazasRefugio() + EVAC_RAPIDA_EXTRA, G.tiles.reduce((s, x) => s + familias(x), 0)));
  const evac = G.tiles.filter(x => x.evac).length; impacto(['plaga'], 1); assert.equal(G.tiles.filter(x => x.evac).length, evac);
});

test('silos, cuidar el monte y mejoras que no hacían nada', () => {
  nueva(); const c = G.res.comida; dar('silos'); assert.equal(G.res.comida, c + SILOS_COMIDA);
  const d = G.res.dinero; impacto(['sequia'], 1); assert.ok(G.res.dinero > d && G.res.dinero <= d + SILOS_TOPE);
  nueva(); G.res.riesgo = 30; const n = G.workers.length; dar('voluntarios'); assert.equal(G.workers.length, n + 1); assert.equal(G.res.riesgo, 30 - VOLUNTARIOS_LADERA);
  const muros = PERKS.find(p => p.id === 'muros'); assert.ok(muros.ok()); dar('canteriaMayor'); assert.ok(!muros.ok(), 'a la ingeniera con la cantería mayor no le sirve');
});

test('todas las mejoras y obras se pintan con sus números, sin huecos', () => {
  nueva(); UI.tab = 'obras';
  for (const k of Object.keys(ACTIONS)) { G.sel = k; const h = pinta(); assert.ok(!/\{\w+\}/.test(h), 'obra ' + k); }
  G.sel = null; G.phase = 'result'; G.snap = {...G.res};
  for (const p of PERKS) { G.result = {offers: [p]}; const h = pinta(); assert.ok(!/\{\w+\}/.test(h), 'mejora ' + p.id); }
});
