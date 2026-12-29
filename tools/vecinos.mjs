// Lo que pesan los vecinos con historia (v20): el bot listo, con las mismas semillas, tratándolos de cuatro maneras.
//   sin:     nadie llama nunca (el juego de antes)
//   no:      siempre dice que no
//   palabra: promete siempre y juega como si nada (cumple de casualidad)
//   cumple:  promete a quien ve más fácil y hace por cumplir antes que nada
// Uso: node tools/vecinos.mjs [partidas]      (por defecto 300 por pueblo y alcalde)
import { cargarTextosDeDisco, listo, jugar } from '../tests/bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';
import { G, T, freeWorkers } from '../js/estado.js';
import { ACTIONS, doAction } from '../js/acciones.js';
import { changeJob, production } from '../js/turnos.js';
import { nb4 } from '../js/util.js';
import { llamarALaPuerta, peticiones, peticionPendiente, responderPeticion, promesas, cumplida, evitaTrabajo } from '../js/vecinos.js';

cargarTextosDeDisco();
const n = +(process.argv[2] || 300);
const obra = (k, sitios) => {
  for (const i of sitios ?? G.tiles.map((x, j) => j)) {
    if (!ACTIONS[k].valid(T(i), i)) continue;
    G.sel = k; const ok = doAction(i); G.sel = null; if (ok) return true;
  }
  return false;
};
const prados = () => G.tiles.map((x, i) => i).filter(i => T(i).t === 'P' && !G.SLIDE.includes(i) && !nb4(i).some(j => ['R', 'M'].includes(T(j).t)));
const CASA = {riada: ['sacos', 'evacuar'], temporal: ['sacos', 'evacuar'], tormenta: ['pararrayos', 'evacuar'], alud: ['evacuar'], incendio: ['evacuar']};
function intenta(p) {
  if (cumplida(p)) return;
  if (p.tipo === 'casa') { for (const k of CASA[p.k]) if (obra(k, [p.casa]) && cumplida(p)) return; if (G.alc === 'ingeniera') obra('contrafuerte', [p.casa]); }
  else if (p.tipo === 'reparar') obra('reparar', [p.casa]);
  else if (ACTIONS[p.tipo]) obra(p.tipo, p.tipo === 'muro' || p.tipo === 'dique' ? null : prados());
}
// Lo que cuesta, a ojo, cada petición: el orden en que un jugador sensato elegiría.
const FACIL = ['reparar', 'comida', 'casa', 'recaudar', 'cantera', 'bosque', 'dique', 'observatorio', 'refugio', 'muro', 'aljibe'];
const cuenta = {};
function bot(modo) {
  return (semilla) => {
    const b = listo(semilla), preparar = b.preparar;
    b.preparar = () => {
      if (modo === 'sin') return preparar();
      if (G.turn === 1) {
        llamarALaPuerta();
        if (peticionPendiente()) { const l = peticiones(); responderPeticion(modo === 'no' ? -1 : (modo === 'palabra' ? 0 : l.map((p, i) => [FACIL.indexOf(p.tipo), i]).sort((x, y) => x[0] - y[0])[0][1])); }
      }
      if (modo === 'cumple') { for (const j in G.alloc) while (G.alloc[j].length) changeJob(j, -1); promesas().forEach(intenta); }
      preparar();
      if (modo === 'cumple') promesas().forEach(p => {
        const k = evitaTrabajo(p);
        if (k) { while (G.alloc[k].length) { changeJob(k, -1); changeJob(k === 'talar' ? 'cantera' : 'talar', 1); if (!freeWorkers().length) continue; } }
        if (p.tipo === 'comida') for (const j of ['recaudar', 'cantera', 'talar']) while (G.res.comida + production().comida < p.n && G.alloc[j].length) { changeJob(j, -1); changeJob('granja', 1); }
      });
    };
    return b;
  };
}
const MODOS = ['sin', 'no', 'palabra', 'cumple'];
console.log(`% ganadas · moral final media · gente que se fue por ti   (${n} partidas por casilla)`);
const total = {}; MODOS.forEach(m => { total[m] = []; });
for (const town of Object.keys(TOWNS)) for (const alc of ALCALDES.map(a => a.id)) {
  let linea = (town + '/' + alc).padEnd(24);
  for (const modo of MODOS) {
    let gana = 0, moral = 0, fueron = 0;
    for (let s = 0; s < n; s++) {
      const r = jugar({town, alc, semilla: 'vec' + s}, bot(modo)(s));
      if (r.ganada) { gana++; moral += G.res.moral; }
      G.diario.forEach(d => { if (d.seFue) fueron++; if (modo === 'cumple') { const c = cuenta[d.tipo] = cuenta[d.tipo] || {}; c[d.res] = (c[d.res] || 0) + 1; } });
    }
    total[modo].push(100 * gana / n);
    linea += `${modo} ${(100 * gana / n).toFixed(0).padStart(3)} % ${(moral / Math.max(1, gana)).toFixed(0).padStart(3)} ${(fueron / n).toFixed(2)}   `;
  }
  console.log(linea);
}
console.log('\nMedia: ' + MODOS.map(m => m + ' ' + (total[m].reduce((a, b) => a + b, 0) / total[m].length).toFixed(1) + ' %').join(' · '));
console.log('Con «cumple», qué pasó con cada petición:', cuenta);
