// v12 (T-21) · Paquete A de dificultad: tormentas más pequeñas, el pararrayos se gasta, la ladera sufre
// más al talar y picar piedra, y los desastres dobles salen según los pesos de cada pueblo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco } from './bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { rayosTormenta, PARARRAYOS_AGUANTA, LADERA_TALAR, LADERA_CANTERA, LADERA_CANTERO, TEMPORADA } from '../data/balance.js';
import { mulberry32, inyectarAzar } from '../js/azar.js';
import { G, T } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { production } from '../js/turnos.js';
import { RESOLVE } from '../js/desastres.js';
import { riskFor, tileState } from '../js/riesgo.js';
import { t } from '../js/i18n.js';

cargarTextosDeDisco();

function nueva(town = 'villarrio') {
  newGame({town, alc: 'ingeniera', semilla: 1});
  inyectarAzar(mulberry32(1), mulberry32(2));
  G.phase = 'prep';
}

test('las tormentas alcanzan como mucho 9 edificios', () => {
  for (const k of Object.keys(TOWNS)) for (const I of [1, 2, 3]) {
    const r = rayosTormenta(I, TOWNS[k].peligro);
    assert.ok(r >= 5 && r <= 9, `${k} I=${I}: ${r} rayos`);
  }
});

test('el pararrayos se quema tras parar PARARRAYOS_AGUANTA rayos y lo cuenta el parte', () => {
  nueva();
  T(24).rayo = true; T(24).cargas = PARARRAYOS_AGUANTA - 1;      // ayuntamiento, a un rayo de quemarse
  const aviso = t('log.pararrayosRoto', {lugar: 'el ayuntamiento', n: PARARRAYOS_AGUANTA});
  let avisos = 0;
  for (let k = 0; k < 20 && T(24).rayo; k++) { const ev = []; RESOLVE.tormenta(3, ev, {dmg: 0}); avisos += ev.filter(e => e.text === aviso).length; }
  assert.equal(T(24).rayo, false, 'acaba quemándose');
  assert.equal(T(24).cargas, 0);
  assert.equal(avisos, 1, 'el parte avisa una vez de que se ha quemado');
});

test('la ficha dice cuántos rayos le quedan y el mapa de riesgo cuenta el desgaste', () => {
  nueva();
  T(24).rayo = true; T(24).cargas = 0;
  assert.ok(tileState(24).some(s => s.text.includes(`${PARARRAYOS_AGUANTA} rayos`)));
  const nuevo = riskFor(['tormenta'], 3)[24];
  T(24).cargas = PARARRAYOS_AGUANTA - 1;
  assert.ok(tileState(24).some(s => s.text.includes('1 rayo más')));
  const gastado = riskFor(['tormenta'], 3)[24];
  assert.ok(gastado >= nuevo, `gastado ${gastado.toFixed(2)} frente a nuevo ${nuevo.toFixed(2)}`);
});

test('talar y picar piedra debilitan la ladera con los números de balance.js', () => {
  nueva();
  const lenador = G.workers.find(w => w.of === 'lenador'), cantero = G.workers.find(w => w.of === 'cantero'), peon = G.workers.find(w => w.of === 'peon');
  G.alloc.talar = [lenador.id]; assert.equal(production().riesgo, LADERA_TALAR); G.alloc.talar = [];
  G.alloc.cantera = [peon.id]; assert.equal(production().riesgo, LADERA_CANTERA);
  G.alloc.cantera = [cantero.id]; assert.equal(production().riesgo, LADERA_CANTERO);
});

// (v13, T-19 fase 2: el último desastre es ahora el jefe del pueblo; aquí se mira que salen los dos jefes
// y que las parejas de los desastres 5-7 siguen los pesos del pueblo)
test('los dos jefes de cada pueblo salen y las parejas siguen los pesos del pueblo', () => {
  let alud = 0, plagaSequia = 0; const jefes = {};
  for (let s = 1; s <= 300; s++) {
    newGame({town: 'altuzarra', alc: 'ingeniera', semilla: s});
    jefes[G.jefe] = (jefes[G.jefe] || 0) + 1;
    G.schedule.slice(4, 7).forEach(x => { if (x.types.includes('alud')) alud++; });
  }
  assert.equal(Object.keys(jefes).length, 2, 'salen los dos jefes de Altuzarra');
  Object.values(jefes).forEach(v => assert.ok(v > 100, `cada jefe sale en más de 100 de 300 temporadas (${v})`));
  for (let s = 1; s <= 300; s++) {
    newGame({town: 'altuzarra', alc: 'ingeniera', semilla: s});
    G.schedule.slice(4, 7).forEach(x => { if (x.types.includes('plaga') && x.types.includes('sequia')) plagaSequia++; });
  }
  assert.ok(alud > 100, `en Altuzarra el final trae alud en ${alud} de 300 temporadas`);
  assert.ok(plagaSequia < alud, 'plaga + sequía sale mucho menos que el alud');
});
