// El estado de la partida (G) y las consultas más usadas sobre él. Sin pantalla.
// G se importa como enlace vivo: cuando setG() lo cambia, todos los módulos ven el nuevo.
import { TOWNS } from '../data/pueblos.js';
import { OFICIOS, NAMES } from '../data/gente.js';
import { N, BUILD } from '../data/casillas.js';
import { INTENSIDAD, rayosTormenta } from '../data/balance.js';
import { pick, mulberry32, hashStr } from './azar.js';
import { JEFES } from '../data/jefes.js';
import { TRATO_MOD, TIERRA_FIRME_TOPE, ESCARMIENTO } from '../data/tratos.js';
import { t } from './i18n.js';

export let G = null;
export function setG(g) { G = g; }

export const T = (i) => G.tiles[i];
export const town = () => TOWNS[G.town];
export const peligro = () => TOWNS[G.town].peligro || 1;
export const ofName = (w) => t('oficios.' + w.of + '.' + w.g);
export const aytoIdx = () => G.tiles.findIndex(x => x.t === 'A');
export const aytoDown = () => { const i = aytoIdx(); return i >= 0 && G.tiles[i].dmg; };
export const obsOk = () => G.tiles.some(x => x.t === 'O' && !x.dmg);
export const hasType = (k) => G.tiles.some(x => x.t === k);
export const aljibeOk = () => G.tiles.some(x => x.t === 'W' && !x.dmg);
export const granjasOk = () => G.tiles.filter(x => x.t === 'G' && !x.dmg).length;
export const granjasReforzadasOk = () => G.tiles.filter(x => x.t === 'G' && !x.dmg && x.reforzada).length;
// T-19: el agricultor desconfía del parte: un nivel por debajo (puede bajar a 0). v18: sólo sin observatorio sano.
export const obsLevel = () => Math.max(0, Math.min(3, 1 + G.perks.radar + (obsOk() ? 1 : 0) + (G.alc === 'meteorologa' ? 1 : 0)) - (G.alc === 'agricultor' && !obsOk() ? 1 : 0));
export const intensity = (idx) => INTENSIDAD(idx);
export const healthy = (of) => G.workers.some(w => w.of === of && !w.gone && !w.inj);
// T-19 fase 2: el jefe de la temporada (o null) y sus modificadores, sólo en el último desastre.
export const jefe = () => G && G.jefe ? (JEFES[G.town] || []).find(j => j.id === G.jefe) || null : null;
// v16: el trato aceptado para el desastre actual (o null). El desastre del trato llega reforzado con las mismas
// piezas que los jefes, así el mapa de riesgo lo cuenta igual.
export const tratoActivo = () => G && G.trato && G.trato.idx === G.idx ? G.trato : null;
// (v18: cada pueblo tiene los suyos para su peligro propio; los del jefe o el trato mandan sobre ellos)
export const jefeMod = () => {
  const base = town().mod || {}, j = jefe(); if (j && G.idx === G.schedule.length - 1) return {...base, ...j.mod};
  const tr = tratoActivo(); return tr && tr.id !== 'puesto' ? {...base, ...TRATO_MOD, dosCasillas: Math.max(base.dosCasillas || 0, TRATO_MOD.dosCasillas)} : base;
};
// v16, mejoras raras: tope de la ladera («tierra firme») e intensidad con la que llega un desastre
// («escarmentados»: uno que ya ha golpeado llega más flojo; el jefe, no).
export const topeLadera = () => tiene('tierraFirme') ? TIERRA_FIRME_TOPE : 95;
export const intensidadDe = (k, I) => tiene('escarmentados') && G.idx < G.schedule.length - 1 && G.stats.hist.some(h => (h.types || []).includes(k)) ? Math.max(1, I - ESCARMIENTO) : I;
// v15: golpes que le quedan al contrafuerte de una casilla (0 si no tiene; las partidas viejas guardaban true).
export const golpesContra = (x) => x.contra === true ? 1 : (x.contra || 0);
// Los que se ven ahora en la casilla i: durante el impacto van bajando con los sucesos ya enseñados.
export function contraVisto(i) {
  if (G.phase !== 'impact' || !G.impact || !G.snapTiles) return golpesContra(T(i));
  let n = golpesContra(G.snapTiles[i]);
  G.impact.events.slice(0, G.impact.shown).forEach(e => {
    if (e.contra && e.contra[0] === i) n = e.contra[1];
    if ((e.tiles || []).some(([j, k]) => j === i && k === 'ruinas')) n = 0;
  });
  return n;
}
export const nSanos = (of) => G.workers.filter(w => w.of === of && !w.gone && !w.inj).length;
// ¿Tiene la partida esta mejora? (T-19: las propias del alcalde se guardan en G.perks con su id)
export const tiene = (id) => !!(G && G.perks && G.perks[id]);
export const aliveWorkers = () => G.workers.filter(w => !w.gone);
export const W = (id) => G.workers.find(w => w.id === id);

// Casillas especiales del mapa: ladera, nevero, las que quedan bajo la ladera y dónde se trabaja.
export function computeGeo() {
  const L = [], S = [], slide = new Set();
  G.tiles.forEach((x, i) => { if (x.t === 'L') L.push(i); if (x.t === 'S') S.push(i); });
  // DB-04: todas las casillas bajo la ladera, haya o no edificio; quien las usa mira si hay edificio
  // en ese momento (antes la lista se congelaba al empezar o al recargar, y recargar cambiaba las reglas).
  L.forEach(i => { for (let k = 1; k <= 2; k++) { const j = i + 7 * k; if (j < N) slide.add(j); } });
  G.LADERA = L; G.NIEVE = S; G.SLIDE = [...slide];
  const first = (k) => G.tiles.findIndex(x => x.t === k);
  G.WORK = {talar:first('B') >= 0 ? first('B') : first('Q'), cantera:first('L'), granja:first('G'), recaudar:aytoIdx()};
}

export function newWorker(of, temp, g0) {
  const used = new Set(G.workers.map(w => w.name));
  let free = NAMES.filter(n => !used.has(n[0]));
  if (g0 && free.some(n => n[1] === g0)) free = free.filter(n => n[1] === g0);   // (la «voluntaria» es una médica)
  const [name, g] = free.length ? pick(free) : [t('ui.vecino', {n: G.workers.length + 1}), 'm'];
  const houses = G.tiles.map((x, i) => x.t === 'C' ? i : -1).filter(i => i >= 0);
  const w = {id:'w' + (G.nextId++), name, g, of: of || pick(Object.keys(OFICIOS).filter(k => k !== 'peon')), home: pick(houses), inj:0, gone:false, temp:!!temp};
  w.familia = w.home; // la familia con la que vive (si su casa cae, se muda con ella)
  G.workers.push(w);
  return w;
}

// Gente que puede trabajar este turno (ni se ha ido, ni está desanimada, ni herida salvo la enfermera).
// Los heridos de la enfermera trabajan desde el turno 2 (T-19: con el hospital de campaña, desde el 1).
export const heridosTrabajan = () => G.alc === 'enfermera' && (G.turn >= 2 || tiene('hospitalCampana'));
export function availableWorkers() {
  const heridoTrabaja = heridosTrabajan();
  return G.workers.filter(w => !w.gone && !G.desanimados.includes(w.id) && (!w.inj || heridoTrabaja));
}
export const assigned = () => new Set([].concat(G.alloc.talar, G.alloc.cantera, G.alloc.granja, G.alloc.recaudar, G.busy));
export const freeWorkers = () => { const a = assigned(); return availableWorkers().filter(w => !a.has(w.id)); };
export function cleanAlloc() {
  const ok = new Set(availableWorkers().map(w => w.id));
  for (const k in G.alloc) G.alloc[k] = G.alloc[k].filter(id => ok.has(id));
  G.busy = G.busy.filter(id => ok.has(id));
}
// T-19: los edificios que alcanzará la tormenta del desastre que viene. Se sortean con un azar propio
// de ese desastre (no con el de los impactos), así el mapa fino de la meteoróloga puede enseñarlos antes.
// Si cambian los edificios (un refugio nuevo, una casa en ruinas), cambia la lista, igual en el mapa y en el impacto.
export function blancosTormenta(I) {
  const f = mulberry32(hashStr('rayos-' + G.idx + '-' + (G.fc && G.fc.u ? G.fc.u[0] : 0)));
  const rango = Array.from({length: N}, () => f());
  const builds = G.tiles.map((x, i) => BUILD.has(x.t) ? i : -1).filter(i => i >= 0);
  return builds.sort((a, b) => rango[a] - rango[b]).slice(0, rayosTormenta(I, peligro()) + (jefeMod().rayos || 0));
}
export const townName = () => t('pueblos.' + G.town + '.nombre');
