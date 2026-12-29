// v20 · Elegir una obra y pasar de turno: el turno no se termina con una obra a medias, tras construir se
// vuelve al menú de obras y siempre se dice qué turno empieza (y por qué hay menos de los normales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { G } from '../js/estado.js';
import { newGame, newForecast } from '../js/partida.js';
import { ACTIONS, doAction } from '../js/acciones.js';
import { endTurn, avisoTurno } from '../js/turnos.js';
import { render, UI } from '../js/ui/vista.js';

cargarTextosDeDisco();
const app = {innerHTML: ''};
globalThis.document = {getElementById: () => app};
const pinta = () => { UI.screen = 'game'; UI.tab = 'obras'; render(); return app.innerHTML; };
const nueva = () => { newGame({town: 'villarrio', alc: 'ingeniera', semilla: 20}); G.phase = 'prep'; G.res.piedra = 20; };
const rio = () => G.tiles.findIndex((x, i) => ACTIONS.dique.valid(x, i));

test('con una obra elegida no se puede terminar el turno', () => {
  nueva(); assert.ok(pinta().includes('data-go="endturn"'));
  G.sel = 'dique'; const h = pinta();
  assert.ok(!h.includes('data-go="endturn"') && h.includes('data-cancel'));
});

test('tras construir se vuelve a las obras con el aviso, aunque quede gente libre', () => {
  nueva(); G.sel = 'dique'; assert.ok(doAction(rio()));
  assert.equal(G.sel, null);
  const h = pinta(); assert.ok(h.includes(G.msg) && h.includes('data-go="endturn"'));
});

test('si no se puede construir, la obra sigue elegida', () => {
  nueva(); G.res.piedra = 0; G.sel = 'dique'; assert.ok(!doAction(rio())); assert.equal(G.sel, 'dique');
});

test('al pasar de turno se dice cuál empieza y cuál es el último', () => {
  nueva(); endTurn(); assert.match(G.msg, /turno 2 de 3\./);
  endTurn(); assert.match(G.msg, /turno 3 de 3, el último/);
});

test('con turnos de menos se dice por qué, y con los normales no', () => {
  nueva(); assert.equal(avisoTurno(), '');
  G.lostTurn = 1; newForecast(); assert.match(avisoTurno(), /2 turnos.*decisión/);
  newForecast(); assert.equal(avisoTurno(), '');
  G.tiles[G.tiles.findIndex(x => x.t === 'A')].dmg = true; newForecast(); assert.match(avisoTurno(), /sin luz/);
  delete G.turnosMenos; assert.equal(avisoTurno(), '');   // partidas guardadas de antes
});
