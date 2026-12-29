// Lo que pasa entre desastres (resultado, mejora, evento) y al acabar la temporada. Sin pantalla.
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';
import { TEMAS } from '../data/temas.js';
import { TEMPORADA, VECINOS_MINIMOS, MEDALLAS, MEDALLA_PLATA, MEDALLA_ORO } from '../data/balance.js';
import { RUINAS, SOLAR } from './casas.js';
import { RS, pick, shuffle } from './azar.js';
import { G, townName, aliveWorkers, tiene } from './estado.js';
import { newForecast } from './partida.js';
import { PERKS, EVENTS, ofertaMejoras } from './mejoras.js';
import { hayTrato, darPremio } from './tratos.js';
import { NO_SE_RINDE_MORAL } from '../data/tratos.js';
import { PROG, saveProg, cumple } from './progreso.js';
import { borrarPartidaGuardada } from './guardado.js';
import { submitDaily } from './ranking.js';
import { reaccionar } from './vecinos.js';
import { t } from './i18n.js';

// Tras el impacto: comprueba si el pueblo ha caído y ofrece 3 mejoras.
export function toResult() {
  const r = G.res;
  // v16, «el pueblo no se rinde»: una vez, en lugar de perder por falta de vecinos, se queda en el mínimo
  if (r.pop < VECINOS_MINIMOS && r.moral > 0 && tiene('noSeRinde') && !G.rendidoUsado) { G.rendidoUsado = true; r.pop = VECINOS_MINIMOS; r.moral = Math.max(1, r.moral - NO_SE_RINDE_MORAL); G.rendidoAhora = true; } else G.rendidoAhora = false;
  if (r.pop < VECINOS_MINIMOS) G.lost = t('fin.vacio', {pueblo: townName(), n: Math.max(0, r.pop), minimo: VECINOS_MINIMOS});
  else if (r.moral <= 0) G.lost = t('fin.moral');
  else if (!aliveWorkers().length) G.lost = t('fin.nadie');
  reaccionar();   // v20: qué piensan de lo que hiciste (mueve la moral, pero no hace perder)
  G.stats.hist.push({n:G.idx + 1, types:G.fc.real.slice(), pop:r.pop, moral:r.moral, dmg:G.lastDmg});
  if (!G.lost) darPremio();
  G.result = {offers: ofertaMejoras()};
  G.phase = 'result';
}

// Elige una mejora y pasa al evento (si toca), a la siguiente previsión o al final.
export function choosePerk(id) {
  const p = PERKS.find(x => x.id === id); G.msg = ''; p.apply(); G.chosen.push(t('mejoras.' + p.id + '.nombre'));
  G.idx++;
  if (G.idx >= TEMPORADA) return finish();
  // v16: si toca trato, sustituye al evento del pueblo
  if (hayTrato()) { G.phase = 'trato'; return; }
  const cands = EVENTS.filter(e => e.id !== G.lastEvent && e.cond());
  // T-19: con el mercado fijo del tesorero, cuando no toca evento sale el mercado
  const hayEvento = RS() < 0.7 && cands.length;
  if (hayEvento || tiene('mercadoFijo')) {
    const e = hayEvento ? pick(cands) : EVENTS.find(x => x.id === 'mercado'); G.lastEvent = e.id;
    const ctx = {id: e.id}; G.eventCtx = ctx;
    G.event = e.mk(ctx); G.phase = 'event'; return;
  }
  siguienteParte();
}
// Pasa al parte sin perder el aviso de quien acaba de llegar (v17: newForecast lo borraba).
function siguienteParte() { const msg = G.msg; newForecast(); G.msg = msg; G.phase = 'forecast'; }

export function chooseEvent(k) {
  const o = G.event.opts.filter(x => !x.ok || x.ok())[k]; G.msg = ''; o.a();
  G.event = null; G.eventCtx = null; siguienteParte();
}

export function score() {
  return (G.lost ? G.idx : TEMPORADA) * 100 + Math.max(0, G.res.pop) * 10 + G.res.moral * 3 + aliveWorkers().length * 20 + (G.lost ? 0 : 500);
}

// La medalla de la temporada: null si se ha perdido.
export function medalla() {
  if (G.lost) return null;
  const r = G.res, plata = r.pop >= MEDALLA_PLATA.vecinos && r.moral >= MEDALLA_PLATA.moral;
  const oro = plata && r.pop >= MEDALLA_ORO.vecinos && r.moral >= MEDALLA_ORO.moral && !G.tiles.some(x => x.t === RUINAS || x.t === SOLAR);
  return oro ? 'oro' : (plata ? 'plata' : 'bronce');
}

// Cierra la temporada: puntúa, apunta el progreso y mira qué se ha desbloqueado.
export function finish() {
  G.phase = 'end'; G.final = score();
  borrarPartidaGuardada();
  G.medalla = medalla();
  // v17: en el reto diario sólo cuenta el primer intento; los demás son práctica y no tocan el progreso
  if (G.daily && G.retoCuenta === false) { G.practica = true; G.unlocked = []; return; }
  const before = JSON.parse(JSON.stringify(PROG));
  const reached = G.lost ? G.idx : TEMPORADA - 1;
  PROG.total += G.lost ? G.idx : TEMPORADA;
  PROG.seasons += 1;
  PROG.maxIdx[G.town] = Math.max(PROG.maxIdx[G.town] || 0, reached);
  if (!G.lost) { PROG.wins[G.town] = (PROG.wins[G.town] || 0) + 1; PROG.winsAlc = {...(PROG.winsAlc || {}), [G.alc]: ((PROG.winsAlc || {})[G.alc] || 0) + 1}; }
  if (G.daily && G.medalla === 'oro') PROG.retoOro = (PROG.retoOro || 0) + 1;
  G.medallaNueva = !!G.medalla && MEDALLAS.indexOf(G.medalla) > MEDALLAS.indexOf((PROG.medallas || {})[G.town]);
  if (G.medallaNueva) PROG.medallas = {...(PROG.medallas || {}), [G.town]: G.medalla};
  G.record = G.final > (PROG.best || 0); PROG.best = Math.max(PROG.best || 0, G.final);
  G.unlocked = [];
  Object.keys(TOWNS).forEach(k => { const u = TOWNS[k].unlock; if (u && !cumple(u, before) && cumple(u, PROG)) G.unlocked.push(t('fin.desbloqueoPueblo', {nombre: t('pueblos.' + k + '.nombre')})); });
  ALCALDES.forEach(a => { const u = a.unlock; if (u && !cumple(u, before) && cumple(u, PROG)) G.unlocked.push(t('fin.desbloqueoAlcalde', {titulo: t('alcaldes.' + a.id + '.titulo'), nombre: t('alcaldes.' + a.id + '.nombre')})); });
  TEMAS.forEach(m => { if (m.unlock && !cumple(m.unlock, before) && cumple(m.unlock, PROG)) G.unlocked.push(t('fin.desbloqueoTema', {nombre: t('temas.' + m.id + '.nombre')})); });
  saveProg();
  if (G.daily) submitDaily(G.final);
}
