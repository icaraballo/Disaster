// v20: los vecinos con historia. Te piden cosas antes de un desastre, se acuerdan de lo que haces y al final queda
// la crónica. Y lo que siente el pueblo, que se ve en el mapa (luces, humo, plaza). Sin pantalla.
// Usa un azar propio que nace del calendario (como los tratos): no mueve ninguna otra tirada. Lo que pesa en la partida
// (moral, lo que rinde cada uno y quién se marcha) está en data/vecinos.js, PALABRA.
import { VECINOS, PROTAGONISTAS, PALABRA, PAUTAS, CASA_PELIGRO, CASA_PROTEGIDA, COMIDA_MARGEN, CONFIANZA, VIDA } from '../data/vecinos.js';
import { mulberry32, hashStr, pick, shuffle } from './azar.js';
import { VECINOS_MINIMOS } from '../data/balance.js';
import { clamp, cheb } from './util.js';
import { G, T, W, hasType, obsOk, aljibeOk, aytoIdx, freeWorkers, tratoActivo, cleanAlloc } from './estado.js';
import { riskFor } from './riesgo.js';
import { familias, idxRefugio } from './casas.js';
import { t } from './i18n.js';

const azarPropio = (que) => mulberry32(hashStr('vecinos-' + que + '-' + G.schedule[0].u[0]));
const fichas = () => (G && VECINOS[G.town]) || [];
export const ficha = (id) => fichas().find(v => v.id === id) || null;
export const hayVecinos = () => !!(G && G.vecinos);
export const persona = (id) => W(G.vecinos[id].w);
export const vecinoDe = (w) => (w && w.vecino && hayVecinos() && G.vecinos[w.vecino]) ? w.vecino : null;
export const confianza = (id) => G.vecinos[id].conf;
const dice = (id, que, vars) => t('vecinos.' + id + '.' + que, vars);

// Al empezar la temporada: quiénes son los protagonistas de este año, entre los del pueblo. Si otra persona ya tenía ese nombre, se lo cambian.
export function presentarVecinos() {
  if (!fichas().length) return;
  G.vecinos = {}; G.diario = []; G.peticion = null; G.reacciones = [];
  shuffle(fichas(), azarPropio('quienes')).slice(0, PROTAGONISTAS).forEach(v => {
    const w = G.workers.find(x => x.of === v.of && !x.vecino); if (!w) return;
    const otro = G.workers.find(x => x !== w && x.name === v.nombre);
    if (otro) { otro.name = w.name; otro.g = w.g; }
    w.name = v.nombre; w.g = v.g; w.vecino = v.id;
    G.vecinos[v.id] = {w: w.id, conf: 0, pidio: -1, ult: null};
  });
}

// ---------- lo que pueden pedir ----------
// puede: ¿tiene sentido ahora? Devuelve los datos de la petición o null. cumple: ¿está hecho?
// evita: trabajo que prometes no hacer en toda la preparación.
const DANAN_CASAS = ['riada', 'temporal', 'incendio', 'tormenta', 'alud'];
const casaDe = (w) => w && w.home != null && w.home >= 0 && T(w.home).t === 'C' ? w.home : null;
const cuantos = (k) => G.tiles.filter(x => x[k]).length;
export const TIPOS = {
  // se mira el peor de los desastres del parte, sin distinguir cuál es el de verdad: no da pistas
  casa: {peso: 0.8,
    puede: (w) => {
      const c = casaDe(w); if (c == null || T(c).dmg || T(c).evac) return null;
      const posibles = [...new Set([...G.fc.real, ...G.fc.decoy])].filter(k => DANAN_CASAS.includes(k)).sort();
      const peor = posibles.map(k => [k, riskFor([k], G.fc.I)[c]]).sort((a, b) => b[1] - a[1])[0];
      return peor && peor[1] >= CASA_PELIGRO ? {casa: c, k: peor[0], r0: peor[1]} : null;
    },
    cumple: (p) => T(p.casa).t === 'C' && (!!T(p.casa).evac || riskFor([p.k], G.fc.I)[p.casa] <= p.r0 * CASA_PROTEGIDA)},
  reparar: {peso: 2.4,
    puede: (w) => { const c = casaDe(w); return c != null && T(c).dmg ? {casa: c} : null; },
    cumple: (p) => T(p.casa).t === 'C' && !T(p.casa).dmg},
  bosque: {peso: 1.2, evita: 'talar', puede: () => hasType('B') ? {} : null, cumple: (p) => !p.fallado},
  recaudar: {peso: 1.2, evita: 'recaudar', puede: () => ({}), cumple: (p) => !p.fallado},
  cantera: {peso: 1.3, evita: 'cantera', puede: () => G.LADERA.length ? {} : null, cumple: (p) => !p.fallado},
  // uno más de los que había cuando lo pidió
  muro: {peso: 1.3, puede: () => G.tiles.some(x => (x.t === 'L' || x.t === 'S') && !x.muro) ? {n0: cuantos('muro')} : null, cumple: (p) => cuantos('muro') > p.n0},
  dique: {peso: 1.3, puede: () => G.tiles.some(x => (x.t === 'R' || x.t === 'M') && !x.dique) ? {n0: cuantos('dique')} : null, cumple: (p) => cuantos('dique') > p.n0},
  comida: {peso: 1.3,
    puede: () => { const n = Math.ceil(G.res.pop / 6) + COMIDA_MARGEN; return G.res.comida < n ? {n} : null; },
    cumple: (p) => G.res.comida >= p.n},
  refugio: {peso: 1.2, puede: () => G.idx >= 1 && idxRefugio() < 0 && hasType('P') ? {} : null, cumple: () => idxRefugio() >= 0},
  observatorio: {peso: 1.3, puede: () => !hasType('O') && hasType('P') ? {} : null, cumple: () => obsOk()},
  aljibe: {peso: 1.2, puede: () => G.idx >= 1 && !hasType('W') && hasType('P') ? {} : null, cumple: () => aljibeOk()}
};

// Al empezar a prepararse: ¿llama alguien a la puerta? Una sola vez por desastre. Con un trato en marcha, nadie.
export function llamarALaPuerta() {
  if (!hayVecinos() || (G.peticion && G.peticion.idx === G.idx)) return;
  const f = azarPropio('pide-' + G.idx), cuantos = tratoActivo() ? 0 : pick(PAUTAS, azarPropio('pauta'))[G.idx] || 0;
  const cand = [];
  fichas().forEach(v => {
    const s = G.vecinos[v.id], w = s && persona(v.id); if (!w || w.gone) return;
    v.pide.forEach(tipo => {
      const u = f(), datos = TIPOS[tipo].puede(w); if (!datos) return;
      const repite = G.diario.filter(d => d.quien === v.id && d.tipo === tipo).length;
      const descanso = s.pidio < 0 ? 1.2 : Math.min(3, G.idx - s.pidio - 1) * 0.5;
      cand.push({quien: v.id, tipo, estado: 'espera', ...datos,
        puntos: TIPOS[tipo].peso + (datos.r0 || 0) + descanso + u - repite * (tipo === 'reparar' ? 0.5 : 1.5) - (s.conf <= -2 ? 1.5 : 0)});
    });
  });
  cand.sort((a, b) => b.puntos - a.puntos);
  const lista = [];
  cand.forEach(c => { if (lista.length < cuantos && !lista.some(p => p.quien === c.quien || p.tipo === c.tipo)) lista.push(c); });
  lista.forEach(p => { G.vecinos[p.quien].pidio = G.idx; });
  // cuando nadie pide nada, alguien te dice algo al cruzarse contigo: el que más tenga que decir
  let voz = null;
  if (!lista.length) {
    const vivos = Object.keys(G.vecinos).filter(id => !persona(id).gone).map(id => [id, Math.abs(confianza(id)) + f()]).sort((a, b) => b[1] - a[1]);
    if (vivos.length) voz = vivos[0][0];
  }
  G.peticion = {idx: G.idx, lista, voz};
}
const actual = () => G && G.peticion && G.peticion.idx === G.idx ? G.peticion : null;
export const peticiones = () => (actual() || {lista: []}).lista;
export const peticionPendiente = () => !!G && G.phase === 'prep' && peticiones().some(p => p.estado === 'espera');
export const promesas = () => peticiones().filter(p => p.estado === 'si');
export const cumplida = (p) => p.hecho !== undefined ? p.hecho : TIPOS[p.tipo].cumple(p);
export const evitaTrabajo = (p) => TIPOS[p.tipo].evita || null;
// Prometiste no hacer un trabajo y ahora mismo hay gente en él.
export const aPuntoDeFallar = (p) => { const k = evitaTrabajo(p); return !!k && !p.fallado && G.alloc[k].length > 0; };

const BIEN = ['cumplido', 'cumplidoGolpe', 'sorpresa'], MAL = ['roto', 'rotoGolpe'];
const datosTexto = (p) => ({n: p.n || '', desastre: p.k ? t('vecinos.viene.' + p.k) : ''});
// (corto: sin recordar lo de la otra vez, cuando son dos y hay que leerlos juntos)
export const textoPeticion = (p, corto) => {
  const ult = corto ? null : G.vecinos[p.quien].ult;
  const antes = BIEN.includes(ult) ? dice(p.quien, 'vuelveBien') + ' ' : (MAL.includes(ult) ? dice(p.quien, 'vuelveMal') + ' ' : '');
  return antes + dice(p.quien, 'pide.' + p.tipo, datosTexto(p));
};
export const objetivoPeticion = (p) => t('vecinos.objetivo.' + p.tipo, datosTexto(p));
export const comoPeticion = (p) => t('vecinos.como.' + (p.tipo === 'casa' ? 'casa_' + p.k : p.tipo), datosTexto(p));

// Tu respuesta: a quién le das tu palabra (su puesto en la lista) o -1 si a nadie.
export function responderPeticion(k) {
  const l = peticiones(); if (!l.some(p => p.estado === 'espera')) return;
  l.forEach((p, i) => { p.estado = i === k ? 'si' : 'no'; });
  G.msg = l.map(p => t('vecinos.dice', {nombre: persona(p.quien).name, texto: dice(p.quien, p.estado)})).join(' ');
  G.insp = null;
}
// Lo que te dice alguien cuando nadie pide nada (sólo el primer turno). null si no toca.
export function vozSuelta() {
  const a = actual(); if (!a || !a.voz || G.phase !== 'prep' || G.turn > 1 || persona(a.voz).gone) return null;
  const c = confianza(a.voz);
  return {quien: a.voz, texto: dice(a.voz, 'voz.' + (c > 0 ? 'bien' : (c < 0 ? 'mal' : 'normal')))};
}

// Al terminar cada turno: si alguien trabaja en lo que prometiste no hacer, la promesa se rompe.
export function anotarTurno() { peticiones().forEach(p => { const k = evitaTrabajo(p); if (k && G.alloc[k].length) p.fallado = true; }); }
// Justo antes del desastre: qué se ha hecho y qué no.
export function cerrarPeticiones() { peticiones().forEach(p => { p.hecho = TIPOS[p.tipo].cumple(p); if (p.estado === 'espera') p.estado = 'no'; }); }

// Después del desastre: qué piensa cada uno. Deja lo que dicen en G.reacciones y lo apunta en el diario.
// Cumplir o fallar mueve la moral. Quien ya estaba dolido y ve que le vuelves a fallar, se marcha. Esto nunca hace perder
// la partida por sí solo: ni deja la moral a 0 ni al pueblo por debajo del mínimo.
export function reaccionar() {
  G.reacciones = [];
  if (!hayVecinos()) return;
  peticiones().forEach(p => {
    if (p.res) return;
    const antes = p.casa != null && G.snapTiles ? G.snapTiles[p.casa] : null;
    const golpe = p.tipo === 'casa' && !!antes && !antes.dmg && (T(p.casa).t !== 'C' || T(p.casa).dmg);
    if (p.estado === 'si') p.res = (p.hecho ? 'cumplido' : 'roto') + (golpe ? 'Golpe' : '');
    else p.res = p.hecho ? 'sorpresa' : (golpe ? 'negadoGolpe' : 'no');
    const s = G.vecinos[p.quien], w = persona(p.quien), seVa = s.conf < 0 && MAL.includes(p.res) && !w.gone;
    s.ult = p.res; s.conf = clamp(s.conf + CONFIANZA[p.res], -2, 2);
    const antesMoral = G.res.moral, m = PALABRA.moral[p.res] || 0;
    if (!G.lost) {
      G.res.moral = m < 0 ? Math.max(Math.min(1, antesMoral), antesMoral + m) : Math.min(100, antesMoral + m);
      if (seVa) { w.gone = true; G.res.pop = Math.max(Math.min(G.res.pop, VECINOS_MINIMOS), G.res.pop - 1); cleanAlloc(); }
    }
    G.diario.push({n: G.idx + 1, quien: p.quien, tipo: p.tipo, res: p.res, k: p.k || null, types: G.fc.real.slice(), seFue: w.gone && seVa});
    if (p.res !== 'no') G.reacciones.push({quien: p.quien, res: p.res, texto: dice(p.quien, w.gone && seVa ? 'seVa' : p.res), moral: G.res.moral - antesMoral, seFue: w.gone && seVa});
  });
}

// Lo que rinde de más o de menos en cada trabajo, según lo que siente por ti.
export function ganas(w) {
  const id = vecinoDe(w); if (!id) return 0;
  const c = confianza(id); return c >= 2 ? PALABRA.rinde : (c < 0 ? -PALABRA.rinde : 0);
}
export const ganasDinero = (w) => ganas(w) / PALABRA.rinde * PALABRA.rindeDinero;

// ---------- la crónica ----------
const estadoFinal = (id) => persona(id).gone ? 'ido' : (confianza(id) > 0 ? 'bien' : (confianza(id) < 0 ? 'mal' : 'normal'));
export function cronica() {
  if (!hayVecinos()) return null;
  return {
    sucesos: G.diario.map(d => ({...d, texto: t('cronica.' + d.tipo + '.' + d.res, {nombre: persona(d.quien).name, desastre: d.k ? t('vecinos.viene.' + d.k) : ''}) + (d.seFue ? ' ' + t('cronica.seFue', {nombre: persona(d.quien).name}) : '')})),
    finales: Object.keys(G.vecinos).map(id => ({quien: id, estado: estadoFinal(id), texto: dice(id, 'fin.' + estadoFinal(id))}))
  };
}

// ---------- lo que se ve en el mapa ----------
// Qué hora es: 0 por la mañana, 1 al anochecer. El último turno antes del desastre siempre cae la tarde.
export function hora() {
  if (!G) return 0;
  if (G.phase === 'prep') return G.maxTurns > 1 ? Math.min(1, (G.turn - 1) / (G.maxTurns - 1)) : 1;
  return ['result', 'event', 'trato', 'end'].includes(G.phase) ? 0.85 : 0;
}
// Un número fijo de 0 a 1 para cada casa: cuáles se apagan antes cuando baja el ánimo.
const aguante = (i) => (hashStr('luz' + i) % 1000) / 1000;
// Qué casas tienen luz y humo en la chimenea. Vacías, dañadas o evacuadas, a oscuras. En la casa de un vecino con
// historia manda lo que siente por ti; en las demás, la moral del pueblo.
export function casasConVida() {
  const animo = clamp(G.res.moral, 0, 100) / 100, out = {};
  G.tiles.forEach((x, i) => {
    if (x.t !== 'C' || x.dmg || x.evac || !familias(x)) return;
    const suyos = G.workers.filter(w => w.home === i && !w.gone && vecinoDe(w)).map(w => confianza(w.vecino));
    const c = suyos.length ? (Math.min(...suyos) < 0 ? -1 : Math.max(...suyos)) : 0;
    const luz = c < 0 ? false : (c > 0 ? true : aguante(i) < 0.2 + animo);
    out[i] = {luz, humo: luz && (c > 0 || aguante(i) < animo - 0.1)};
  });
  return out;
}
// La plaza: el prado sin obras más cercano al ayuntamiento. null si no queda ninguno al lado.
export function plaza() {
  const a = aytoIdx(); if (a < 0) return null;
  const p = G.tiles.map((x, i) => x.t === 'P' && !x.sacos ? i : -1).filter(i => i >= 0).sort((x, y) => cheb(a, x) - cheb(a, y) || x - y);
  return p.length && cheb(a, p[0]) <= 2 ? p[0] : null;
}
// Quién está en la plaza: por la tarde, quien no trabaja, si hay ánimo. Quien está dolido contigo se queda en casa.
export function enLaPlaza() {
  if (hora() < 0.8 || G.res.moral < VIDA.plazaMoral || plaza() == null) return [];
  const libres = G.phase === 'prep' ? freeWorkers() : G.workers.filter(w => !w.gone);
  const van = libres.filter(w => !w.inj && !(vecinoDe(w) && confianza(w.vecino) < 0));
  return van.length >= 2 ? van.map(w => w.id) : [];
}
export const hayBanderines = () => G.res.moral >= VIDA.banderinesMoral && plaza() != null && !G.tiles.some(x => x.t === 'U' || x.t === 'V');
