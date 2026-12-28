// v16 (T-19 fase 3): el regalo inicial, los tratos entre desastres y las mejoras raras. Sin pantalla.
// Los sorteos usan un azar propio que nace del calendario de la temporada: en el reto diario son iguales para
// todos y no mueven ninguna otra tirada.
import { REGALOS, REGALOS_PRECIO, REGALO, TRATOS, TRATOS_CUANTOS, TRATOS_PESO, DANAN, TRATO_RIESGO_MINIMO, RASGUNO_MAX, PUESTO_MAX,
  RARAS, RARAS_TARDE, TARDE_DESDE, TIERRA_FIRME_TOPE } from '../data/tratos.js';
import { TEMPORADA, VECINOS_MINIMOS } from '../data/balance.js';
import { mulberry32, hashStr, pick, shuffle, wpick } from './azar.js';
import { clamp, cap } from './util.js';
import { G, T, aytoIdx, newWorker, tiene, tratoActivo } from './estado.js';
import { newForecast } from './partida.js';
import { PERKS, seUne } from './mejoras.js';
import { riskFor } from './riesgo.js';
import { familias, nombreCasa } from './casas.js';
import { t } from './i18n.js';

const azarPropio = (que) => mulberry32(hashStr(que + '-' + G.schedule[0].u[0]));

// ---------- el regalo inicial ----------
// Dos regalos sencillos y uno con precio. El adelanto dice qué mejora trae.
export function ofrecerRegalo() {
  const f = azarPropio('regalo');
  const propias = PERKS.filter(p => p.alc === G.alc && !p.maestra);
  const precio = pick(REGALOS_PRECIO.filter(id => id !== 'adelanto' || propias.length), f);
  G.regalos = shuffle(REGALOS, f).slice(0, 2).map(id => ({id})).concat([{id: precio, ...(precio === 'adelanto' ? {mejora: pick(propias, f).id} : {})}]);
  G.phase = 'regalo';
}
const DAR = {
  madera: () => { G.res.madera += REGALO.madera; },
  piedra: () => { G.res.piedra += REGALO.piedra; },
  dinero: () => { G.res.dinero += REGALO.dinero; },
  persona: () => { G.msg = seUne(newWorker()); },
  animo: () => { G.res.moral = clamp(G.res.moral + REGALO.animo, 0, 100); },
  adelanto: (r) => { G.res.dinero -= REGALO.adelantoDinero; PERKS.find(p => p.id === r.mejora).apply(); G.chosen.push(t('mejoras.' + r.mejora + '.nombre')); },
  observatorio: () => {
    G.res.dinero -= REGALO.observatorioDinero; G.res.madera += REGALO.observatorioMadera;
    // en un prado seguro: lejos del agua, de la ladera y de los aludes
    const prados = G.tiles.map((x, i) => x.t === 'P' ? i : -1).filter(i => i >= 0);
    const agua = (i) => [i - 7, i + 7, i % 7 ? i - 1 : -1, i % 7 < 6 ? i + 1 : -1].some(j => G.tiles[j] && ['R', 'M'].includes(G.tiles[j].t));
    const seguro = prados.filter(i => !agua(i) && !G.SLIDE.includes(i) && !G.NIEVE.some(s => s % 7 === i % 7));
    T((seguro.length ? seguro : prados)[0]).t = 'O';
  },
  cuadrilla: () => { G.res.comida -= REGALO.cuadrillaComida; G.msg = Array.from({length: REGALO.cuadrillaPersonas}, () => seUne(newWorker())).join(' '); },
  almacen: () => { G.res.madera += REGALO.almacenMadera; G.res.piedra += REGALO.almacenPiedra; G.res.dinero += REGALO.almacenDinero; G.lostTurn = 1; }
};
export function elegirRegalo(k) {
  const r = G.regalos[k];
  if (!r) return;
  G.msg = ''; DAR[r.id](r);
  G.regalo = r.id; G.regalos = null;
  const msg = G.msg; newForecast(); G.msg = msg;   // el parte se rehace: el observatorio, el turno de menos y la moral ya cuentan
  G.phase = 'forecast';
}

// ---------- los tratos ----------
const dana = (tipos) => tipos.some(k => DANAN.includes(k));
const sePoneAPrueba = (s) => !!s && dana(s.types) && dana(s.decoy);

// Al empezar la temporada: en qué desastres habrá trato, de qué tipo y con qué premio.
export function planTratos() {
  const f = azarPropio('tratos'), u = f();
  const cuantos = u < TRATOS_CUANTOS[0] ? 0 : (u < TRATOS_CUANTOS[0] + TRATOS_CUANTOS[1] ? 1 : 2);
  const tipos = shuffle(TRATOS, f), libres = RARAS.filter(p => p !== 'solera'), plan = [];
  for (let n = 0; n < cuantos; n++) {
    const peso = {};
    for (let i = 1; i < TEMPORADA - 1; i++) if (sePoneAPrueba(G.schedule[i]) && !plan.some(p => p.idx === i)) peso[i] = TRATOS_PESO[i];
    if (!Object.keys(peso).length) break;
    const idx = +wpick(peso, f), id = tipos[n];
    let premio;
    if (id === 'casa' && f() < 0.5) premio = 'solera';
    else {
      const cand = libres.filter(p => (idx < TARDE_DESDE || RARAS_TARDE.includes(p)) && !plan.some(q => q.premio === p));
      premio = pick(cand, f);
    }
    plan.push({idx, id, premio});
  }
  G.tratos = plan;
}

// Tras elegir la mejora: ¿toca trato en el desastre que viene? Deja la oferta en G.tratoOferta.
export function hayTrato() {
  const p = (G.tratos || []).find(x => x.idx === G.idx), s = G.schedule[G.idx];
  if (!p || !sePoneAPrueba(s) || tiene(p.premio)) return false;
  const o = {...p}, a = riskFor(s.types, s.I), b = riskFor(s.decoy, s.I), peligro = (i) => Math.min(a[i], b[i]);
  if (o.id === 'ayuntamiento') { if (!T(aytoIdx()).dmg && peligro(aytoIdx()) >= TRATO_RIESGO_MINIMO) o.casa = aytoIdx(); else o.id = 'casa'; }
  if (o.id === 'casa') {
    // la casa sana y habitada con más peligro en las dos opciones, mejor si vive alguien de tu gente
    const vive = (i) => G.workers.some(w => w.home === i && !w.gone) ? 1 : 0;
    const c = G.tiles.map((x, i) => x.t === 'C' && !x.dmg && familias(x) > 0 && peligro(i) >= TRATO_RIESGO_MINIMO ? i : -1).filter(i => i >= 0)
      .sort((x, y) => vive(y) - vive(x) || peligro(y) - peligro(x) || x - y);
    if (c.length) { o.casa = c[0]; o.nombre = nombreCasa(c[0]); }
  }
  // (el ayuntamiento sin peligro pasa a ser una casa, y sin ninguna casa en peligro, todo el pueblo)
  if (o.id === 'casa' && o.casa == null) { o.id = 'rasguno'; if (o.premio === 'solera') o.premio = 'hombro'; if (tiene(o.premio)) return false; }
  G.tratoOferta = o;
  return true;
}
export function responderTrato(si) {
  const o = G.tratoOferta; G.tratoOferta = null;
  G.trato = si ? o : null;
  newForecast(); G.phase = 'forecast';
}

export const nombreTrato = (o) => o.id === 'casa' ? cap(o.nombre || t('nombres.C')) : t('tratos.' + o.id + '.nombre');
export const objetivoTrato = (o) => t('tratos.' + o.id + '.objetivo', {casa: o.nombre || t('nombres.C'), n: o.id === 'puesto' ? PUESTO_MAX : RASGUNO_MAX});

// Al acabar el impacto: ¿se ha cumplido? golpeadas = casillas que se han dañado; perdidos = vecinos que se han ido.
export function evaluarTrato(golpeadas, perdidos, ev) {
  const o = tratoActivo(); if (!o) return;
  const aguanta = G.res.moral > 0 && (G.res.pop >= VECINOS_MINIMOS || (tiene('noSeRinde') && !G.rendidoUsado));
  const cumple = {
    casa: () => !golpeadas.has(o.casa), ayuntamiento: () => !golpeadas.has(o.casa),
    rasguno: () => golpeadas.size <= RASGUNO_MAX, salvo: () => perdidos <= 0, puesto: () => golpeadas.size <= PUESTO_MAX
  }[o.id]();
  o.ok = aguanta && cumple;
  (G.stats.tratos = G.stats.tratos || []).push({n: G.idx + 1, id: o.id, ok: o.ok});
  ev.push({text: t(o.ok ? 'log.tratoCumplido' : 'log.tratoFallido', {nombre: nombreTrato(o), premio: t('mejoras.' + o.premio + '.nombre')}), kind: o.ok ? 'good' : 'warn'});
}
// En el resultado: la mejora rara, si se ha cumplido (una sola vez).
export function darPremio() {
  const o = tratoActivo(); if (!o || !o.ok || o.dado) return;
  o.dado = true;
  G.perks[o.premio] = true;
  if (o.premio === 'solera') T(o.casa).solera = true;
  if (o.premio === 'tierraFirme') G.res.riesgo = Math.min(G.res.riesgo, TIERRA_FIRME_TOPE);
  G.chosen.push(t('mejoras.' + o.premio + '.nombre'));
}
