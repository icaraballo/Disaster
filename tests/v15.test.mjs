// v15 · Lo que se ve: golpes del contrafuerte (también durante el impacto), texto de los diques que rompe el
// jefe y heridos de la enfermera que trabajan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { G, T, contraVisto, golpesContra, availableWorkers, heridosTrabajan } from '../js/estado.js';
import { newGame, newForecast } from '../js/partida.js';
import { startImpact, damage, RESOLVE } from '../js/desastres.js';
import { tileState } from '../js/riesgo.js';
import { TEMPORADA } from '../data/balance.js';

cargarTextosDeDisco();

test('contrafuerte: la ficha dice los golpes que quedan y en el impacto bajan con cada suceso', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 2});
  const casa = G.tiles.findIndex(x => x.t === 'C');
  T(casa).contra = 2;
  assert.ok(tileState(casa).some(s => s.text === 'Con contrafuerte (aguanta 2 golpes)'));
  T(casa).contra = 1;
  assert.ok(tileState(casa).some(s => s.text === 'Con contrafuerte (aguanta 1 golpe)'));
  assert.equal(golpesContra({contra: true}), 1, 'partidas guardadas de antes');

  T(casa).contra = 2;
  G.fc.real = ['sequia']; G.res.riesgo = 0;
  startImpact();
  const ev = [...damage(casa, 'rayo', {dmg: 0}), ...damage(casa, 'rayo', {dmg: 0})];
  G.impact = {events: ev, shown: 0};
  assert.equal(contraVisto(casa), 2);
  G.impact.shown = 1; assert.equal(contraVisto(casa), 1);
  G.impact.shown = 2; assert.equal(contraVisto(casa), 0);
});

test('jefes de agua: un dique o una escollera normal que se rompe no se cuenta como «barato»', () => {
  const roto = (town, jefe, tipo, letra, patron) => {
    let visto = false;
    for (let s = 1; s <= 60 && !visto; s++) {
      newGame({town, alc: 'ingeniera', semilla: s});
      if (G.jefe !== jefe) continue;
      G.idx = TEMPORADA - 1; newForecast();
      G.tiles.forEach(x => { if (x.t === letra) x.dique = true; });
      const ev = []; RESOLVE[tipo](3, ev, {dmg: 0});
      assert.ok(!ev.some(e => /barato/.test(e.text)), 'habla de un dique barato');
      visto = ev.some(e => patron.test(e.text));
    }
    assert.ok(visto, jefe + ': no se ha visto el texto');
  };
  roto('errekalde', 'riadaSiglo', 'riada', 'R', /se lleva (un|\d+) diques?\./);
  roto('arrieta', 'marDeFondo', 'temporal', 'M', /rompen (una|\d+) escolleras?\./);
});

test('un dique barato que cede sigue contándose como barato', () => {
  let visto = false;
  for (let s = 1; s <= 40 && !visto; s++) {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla: s});
    G.tiles.forEach(x => { if (x.t === 'R') { x.dique = true; x.cheap = true; } });
    const ev = []; RESOLVE.riada(1, ev, {dmg: 0});
    assert.ok(!ev.some(e => /se lleva (un|\d+) dique/.test(e.text)));
    visto = ev.some(e => /barato/.test(e.text));
  }
  assert.ok(visto);
});

test('enfermera: los heridos trabajan desde el turno 2, o desde el 1 con el hospital de campaña', () => {
  newGame({town: 'villarrio', alc: 'enfermera', semilla: 2});
  const w = G.workers[0]; w.inj = 1;
  const puede = () => availableWorkers().some(v => v.id === w.id);
  assert.ok(!heridosTrabajan() && !puede());
  G.turn = 2; assert.ok(heridosTrabajan() && puede());
  G.turn = 1; G.perks.hospitalCampana = true; assert.ok(heridosTrabajan() && puede());
});
