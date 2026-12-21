// T-17 · Previsión honesta, calendario con enfriamiento, memoria del pueblo y textos vivos.
// Uso: npm test   (o node --test tests/prevision-y-memoria.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { MEMORIA_BONUS } from '../data/balance.js';
import { G } from '../js/estado.js';
import { newGame, newForecast, afinarPrevision, desastresVistos, tieneMemoria } from '../js/partida.js';
import { doAction } from '../js/acciones.js';
import { endTurn } from '../js/turnos.js';
import { startImpact } from '../js/desastres.js';
import { migrarGuardado } from '../js/guardado.js';
import { render, UI } from '../js/ui/vista.js';

cargarTextosDeDisco();

function crearDomMinimo() {
  const el = {innerHTML: ''};
  globalThis.document = {
    getElementById: () => el,
    querySelector: () => null,
    querySelectorAll: () => [],
    documentElement: {dataset: {}, style: {setProperty: () => {}}}
  };
  return el;
}

test('calendario con enfriamiento: nunca salen dos desastres simples iguales seguidos', () => {
  for (const town of Object.keys(TOWNS)) {
    for (let s = 1; s <= 150; s++) {
      newGame({town, alc: 'ingeniera', semilla: s});
      for (let i = 1; i < G.schedule.length - 1; i++) {   // (el último es el jefe del pueblo, T-19 fase 2)
        const a = G.schedule[i - 1].types, b = G.schedule[i].types;
        if (b.length === 1) assert.ok(!a.includes(b[0]), `${town} semilla ${s} paso ${i}: repitió ${b[0]} tras ${a.join('+')}`);
      }
    }
  }
});

test('previsión honesta: el % mostrado coincide con la tasa real de aciertos y existen sorpresas', () => {
  const N = 1200;
  let aciertos = 0, sumaP = 0, sorpresas = 0;
  for (let s = 1; s <= N; s++) {
    newGame({town: 'villarrio', alc: 'ingeniera', semilla: s});
    G.phase = 'prep';
    endTurn(); endTurn(); // turno 3 (justo antes del impacto)
    sumaP += G.fc.pFav / 100;
    if (G.fc.acierta) aciertos++;
    if (G.fc.pReal < 50) sorpresas++;
  }
  const esperado = sumaP / N, real = aciertos / N;
  assert.ok(sorpresas > 100, `debería haber sorpresas reales (hubo ${sorpresas})`);
  assert.ok(Math.abs(real - esperado) < 0.04, `tasa real ${(real * 100).toFixed(1)}% vs media pFav ${(esperado * 100).toFixed(1)}%`);
});

test('sondeo de la meteoróloga corrige un parte equivocado y confirma el real al 100 %', () => {
  newGame({town: 'villarrio', alc: 'meteorologa', semilla: 1});
  G.phase = 'prep'; G.res.dinero = 50;
  // Forzamos un parte equivocado para comprobar que el sondeo le da la vuelta.
  G.fc.uFallo = 0.99;
  afinarPrevision();
  assert.equal(G.fc.acierta, false);
  assert.ok(G.fc.pReal < 50);
  const sede = G.tiles.findIndex(x => x.t === 'A');
  G.sel = 'sondeo';
  assert.equal(doAction(sede), true);
  assert.equal(G.fc.acierta, true);
  assert.equal(G.fc.pFav, 100);
  assert.equal(G.fc.pReal, 100);
});

test('memoria del pueblo: haber sufrido un tipo sube pFav en +MEMORIA_BONUS (con tope 98)', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 7});
  const sinMem = G.fc.pFav;
  const real = G.fc.real.slice();
  assert.equal(tieneMemoria(real), false);
  G.stats.hist.push({n: 1, types: real, pop: 40, moral: 70, dmg: 0});
  assert.equal(tieneMemoria(real), true);
  assert.ok(desastresVistos().has(real[0]));
  newForecast();
  assert.equal(G.fc.pFav, Math.min(98, sinMem + MEMORIA_BONUS));
});

test('interfaz del parte y del impacto: muestra comentario, memoria del pueblo y texto de sorpresa', () => {
  const el = crearDomMinimo();
  UI.screen = 'play'; UI.tab = 'aviso';
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 4});
  const real = G.fc.real.slice();
  G.stats.hist.push({n: 1, types: real, pop: 40, moral: 70, dmg: 0});
  newForecast();
  render();
  assert.ok(el.innerHTML.includes('Memoria del pueblo'), 'muestra la memoria del pueblo');
  assert.ok(el.innerHTML.includes('ya golpeó'), 'marca el desastre conocido');
  // Simulamos sorpresa en el impacto (pReal < 50)
  G.fc.pReal = 28; G.fc.pFav = 72; G.fc.acierta = false;
  startImpact();
  render();
  assert.ok(el.innerHTML.includes('¡Sorpresa!'), 'muestra el texto de sorpresa cuando falla el parte');
});

test('migración de guardado v8 rellena uFallo, uTexto, pFav, acierta y histFav', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 2});
  const sobre = {v: 1, G: JSON.parse(JSON.stringify(G))};
  sobre.G.schedule.forEach(s => { delete s.uFallo; delete s.uTexto; });
  delete sobre.G.fc.uFallo; delete sobre.G.fc.uTexto; delete sobre.G.fc.pFav; delete sobre.G.fc.acierta; delete sobre.G.fc.histFav;
  const mig = migrarGuardado(sobre);
  assert.ok(mig);
  assert.equal(typeof mig.G.fc.pFav, 'number');
  assert.equal(typeof mig.G.fc.acierta, 'boolean');
  assert.ok(Array.isArray(mig.G.fc.histFav));
  assert.ok(Array.isArray(mig.G.schedule[0].uTexto));
});
