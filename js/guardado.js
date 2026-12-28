// Guardado de la partida en curso en localStorage, con versión de esquema y estado del azar (RS y RI).
// Sin pantalla: sólo lee y escribe en localStorage si está disponible.
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';
import { estadoAzar, restaurarAzar } from './azar.js';
import { G, setG, computeGeo } from './estado.js';
import { PERKS, EVENTS } from './mejoras.js';
import { N } from '../data/casillas.js';
import { JOBS } from '../data/gente.js';
import { TEMPORADA } from '../data/balance.js';

export const ESQUEMA_GUARDADO = 1;
export const CLAVE_PARTIDA = 'disaster-partida';

// El almacén del navegador, o null. Con los datos del sitio bloqueados, sólo mirarlo ya da error.
export function almacen() { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch (e) { return null; } }

export let falloGuardado = null;
export function limpiarFalloGuardado() { falloGuardado = null; }

// ¿Está entera la partida? (v17) Si le falta algo que la pantalla necesita, «Continuar» se rompía cada vez.
const esObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const NUMEROS = ['pop', 'heridos', 'moral', 'dinero', 'madera', 'piedra', 'comida', 'riesgo'];
const LO_DE_CADA_FASE = {
  regalo: (g) => Array.isArray(g.regalos), trato: (g) => esObj(g.tratoOferta), forecast: () => true, prep: () => true, event: () => true,
  impact: (g) => esObj(g.impact) && Array.isArray(g.impact.events) && Array.isArray(g.snapTiles) && esObj(g.snap),
  result: (g) => esObj(g.result) && Array.isArray(g.result.offers) && esObj(g.snap), end: () => true
};
export function partidaEntera(g) {
  return !!LO_DE_CADA_FASE[g.phase] && LO_DE_CADA_FASE[g.phase](g)
    && g.tiles.length === N && g.tiles.every(x => esObj(x) && typeof x.t === 'string') && g.schedule.length === TEMPORADA && Number.isInteger(g.idx) && g.idx >= 0 && g.idx < TEMPORADA
    && Number.isFinite(g.turn) && Number.isFinite(g.maxTurns)
    && esObj(g.res) && NUMEROS.every(k => Number.isFinite(g.res[k]))
    && ['workers', 'busy', 'desanimados', 'chosen'].every(k => Array.isArray(g[k]))
    && esObj(g.alloc) && JOBS.every(k => Array.isArray(g.alloc[k])) && esObj(g.perks)
    && esObj(g.stats) && ['cause', 'saves', 'builds'].every(k => esObj(g.stats[k])) && Array.isArray(g.stats.hist)
    && esObj(g.fc) && Array.isArray(g.fc.real) && Array.isArray(g.fc.decoy) && Array.isArray(g.fc.hist) && Number.isFinite(g.fc.pReal);
}

// Migra un sobre guardado al esquema actual. Devuelve null si está dañado o es de una versión incompatible.
export function migrarGuardado(sobre) {
  if (!sobre || typeof sobre !== 'object' || typeof sobre.v !== 'number') return null;
  if (sobre.v < 1 || sobre.v > ESQUEMA_GUARDADO) return null;
  const g = sobre.G;
  if (!g || !TOWNS[g.town] || !ALCALDES.some(a => a.id === g.alc) || !Array.isArray(g.tiles) || !Array.isArray(g.schedule)) return null;
  if (!partidaEntera(g)) return null;
  g.tiles.forEach(x => {
    if (x.contra === undefined) x.contra = false;
    if (x.reforzada === undefined) x.reforzada = false;
    if (x.cargas === undefined) x.cargas = 0;   // v12: rayos que ya ha parado el pararrayos
  });
  if (g.sondeoHecho === undefined) g.sondeoHecho = false;
  if (g.eventCtx === undefined) g.eventCtx = g.lastEvent ? {id: g.lastEvent} : null;
  g.schedule.forEach(s => {
    if (s.uFallo === undefined) s.uFallo = 0;
    if (!Array.isArray(s.uTexto)) s.uTexto = [0, 0];
    if (!Array.isArray(s.uVuelco)) s.uVuelco = [0, 0, 0, 0, 0, 0];   // v18: en las partidas de antes, el parte ya no cambia de favorito
  });
  if (g.fc) {
    if (g.fc.uFallo === undefined) g.fc.uFallo = 0;
    if (!Array.isArray(g.fc.uTexto)) g.fc.uTexto = [0, 0];
    if (!Array.isArray(g.fc.uVuelco)) g.fc.uVuelco = [0, 0, 0, 0, 0, 0];
    if (g.fc.pFav === undefined) g.fc.pFav = Math.max(g.fc.pReal || 50, 100 - (g.fc.pReal || 50));
    if (g.fc.acierta === undefined) g.fc.acierta = (g.fc.pReal ?? 50) >= 50;
    if (!Array.isArray(g.fc.histFav)) g.fc.histFav = (g.fc.hist || []).map(p => Math.max(p, 100 - p));
  }
  sobre.v = ESQUEMA_GUARDADO;
  return sobre;
}

export function borrarPartidaGuardada() {
  try { if (almacen()) localStorage.removeItem(CLAVE_PARTIDA); } catch (e) { /* sin almacenamiento */ }
}

// Comprueba al arrancar si había una partida guardada dañada o de otra versión incompatible.
export function verificarGuardadoInicial() {
  if (!almacen()) return;
  let crudo;
  try { crudo = localStorage.getItem(CLAVE_PARTIDA); } catch (e) { return; }
  if (!crudo) return;
  try {
    const sobre = migrarGuardado(JSON.parse(crudo));
    if (!sobre || sobre.G.phase === 'end') { borrarPartidaGuardada(); if (!sobre) falloGuardado = 'incompatible'; }
  } catch (e) {
    borrarPartidaGuardada();
    falloGuardado = 'incompatible';
  }
}

export function guardarPartida() {
  if (!G || G.phase === 'end') { borrarPartidaGuardada(); return true; }
  if (!almacen()) { falloGuardado = 'guardar'; return false; }
  try {
    const copia = JSON.parse(JSON.stringify(G));
    copia.event = null;
    if (copia.result && Array.isArray(copia.result.offers)) copia.result.offers = copia.result.offers.map(o => ({id: o.id}));
    const sobre = {v: ESQUEMA_GUARDADO, G: copia, azar: estadoAzar()};
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(sobre));
    falloGuardado = null;
    return true;
  } catch (e) {
    falloGuardado = 'guardar';
    return false;
  }
}

// Resumen ligero para el botón «Continuar temporada» del menú (sin mutar G ni el azar).
export function leerResumenGuardado() {
  if (!almacen()) return null;
  let crudo;
  try { crudo = localStorage.getItem(CLAVE_PARTIDA); } catch (e) { return null; }
  if (!crudo) return null;
  try {
    const sobre = migrarGuardado(JSON.parse(crudo));
    if (!sobre || sobre.G.phase === 'end') return null;
    const g = sobre.G;
    return {town: g.town, alc: g.alc, idx: g.idx, daily: g.daily || null, retoCuenta: !!g.daily && g.retoCuenta !== false, phase: g.phase};
  } catch (e) {
    return null;
  }
}

// Carga y restaura la partida guardada en G y en RS/RI.
export function continuarPartida() {
  if (!almacen()) return false;
  let crudo;
  try { crudo = localStorage.getItem(CLAVE_PARTIDA); } catch (e) { falloGuardado = 'cargar'; return false; }
  if (!crudo) return false;
  try {
    const sobre = migrarGuardado(JSON.parse(crudo));
    if (!sobre || sobre.G.phase === 'end') { borrarPartidaGuardada(); falloGuardado = 'incompatible'; return false; }
    const g = sobre.G;
    setG(g);
    computeGeo();
    if (sobre.azar) restaurarAzar(sobre.azar);
    if (g.result && Array.isArray(g.result.offers)) {
      g.result.offers = g.result.offers.map(o => PERKS.find(p => p.id === o.id)).filter(Boolean);
    }
    if (g.phase === 'event') {
      const id = (g.eventCtx && g.eventCtx.id) || g.lastEvent;
      const ev = EVENTS.find(e => e.id === id);
      if (ev) g.event = ev.mk(g.eventCtx || {id});
      else g.phase = 'forecast';
    }
    falloGuardado = null;
    return true;
  } catch (e) {
    borrarPartidaGuardada();
    falloGuardado = 'cargar';
    return false;
  }
}
