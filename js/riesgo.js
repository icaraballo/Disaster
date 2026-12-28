// El mapa de riesgo (probabilidad de daño de cada edificio según la previsión) y la ficha de
// cada casilla (qué le puede pasar, en qué estado está). Sin pantalla.
// Usa los mismos números que los desastres (data/balance.js).
import { BUILD, N } from '../data/casillas.js';
import { DIQUE_ARRASTRE, DIQUE_BARATO_CEDE, TERRAPLEN_ARRASTRE, PASA_AGUA, FAMILIAS_POR_CASA, BOMBAS_SALVAN, riadaP, temporalP, deslizamientoCasillas, rayosTormenta } from '../data/balance.js';
import { clamp, nb4, cheb, pl } from './util.js';
import { G, T, town, peligro, tiene, blancosTormenta, jefeMod, golpesContra, intensidadDe, tratoActivo, topeLadera, aljibeOk, obsOk } from './estado.js';
import { detras, aguantePararrayos, presa, presaSujeta, elegirFocos, nFocos, modFuego, mapaArder, propagarFuego, LADERA_POR_BOSQUE,
  probLadera, probAlud, vecinosCasaDanada, moralCasaDanada } from './desastres.js';
import { mulberry32 } from './azar.js';
import { RUINAS, SOLAR, TERRAPLEN, REFUGIO, familias, elegirAcogida, nombreCasa, plazasUsadas, plazasRefugio, costeRefugio } from './casas.js';
import { t } from './i18n.js';

// ---------- el fuego ----------
// El incendio se propaga de casilla en casilla y no hay fórmula corta para eso: se juega SIMS veces con las
// mismas reglas que el de verdad (propagarFuego) y se cuenta (v17; antes se sumaban focos por distancia y el
// mapa decía 37 % donde pasaba el 15 %). Las tiradas son una tabla fija, siempre la misma: no gasta el azar del
// juego y el número no baila al redibujar.
const SIMS = 1000;
let tiradas = null;
const cacheFuego = new Map();
// {p: probabilidad de arder de cada casilla, bosques: cuántos se queman en cada simulación}
export function simularFuego(I, seco) {
  const arder = mapaArder(modFuego(seco));
  const clave = arder.join() + '|' + G.tiles.map(x => x.t === 'B' ? 'B' : (x.t === 'P' ? 'P' : '')).join() + '|' + nFocos(I) + '|' + (jefeMod().fuegoTope || 0);
  const ya = cacheFuego.get(clave); if (ya) return ya;
  if (!tiradas) { const f = mulberry32(20261228); tiradas = Float64Array.from({length: SIMS * N * 5}, () => f()); }
  const p = new Array(N).fill(0), bosques = [];
  for (let s = 0; s < SIMS; s++) {
    const b0 = s * N * 5;
    const starts = elegirFocos(I, (l) => l.sort((a, b) => tiradas[b0 + a * 5 + 4] - tiradas[b0 + b * 5 + 4]));
    let n = 0;
    propagarFuego(starts, arder, (c, k) => tiradas[b0 + c * 5 + k]).burned.forEach(i => { p[i]++; if (T(i).t === 'B') n++; });
    bosques.push(n);
  }
  const r = {p: p.map(v => v / SIMS), bosques};
  if (cacheFuego.size > 40) cacheFuego.clear();
  cacheFuego.set(clave, r);
  return r;
}

// ---------- la ladera ----------
const hayBajoLadera = () => G.SLIDE.some(i => BUILD.has(T(i).t));   // como en startImpact: ruinas y solares no cuentan
const secoCon = (types) => !!G.dry || (types.includes('sequia') && !aljibeOk()) || types.includes('ola');
// Probabilidad de que haya un deslizamiento si llegan estos desastres. Con incendio cuenta los bosques que se
// quemarán, que desgastan la ladera antes de que pueda caer. 0 si no hay nada debajo o la sujeta la gran presa.
export function riesgoLadera(types, fuerza) {
  if (!hayBajoLadera() || presaSujeta()) return 0;
  if (!types.includes('incendio')) return probLadera(types, fuerza);
  const {bosques} = simularFuego(intensidadDe('incendio', fuerza), secoCon(types));
  return bosques.reduce((s, n) => s + probLadera(types, fuerza, clamp(G.res.riesgo + LADERA_POR_BOSQUE * n, 0, topeLadera())), 0) / bosques.length;
}
// La misma, según el parte (la que enseña el aviso).
export const riesgoLaderaParte = () => { const f = G.fc, p = f.pReal / 100; return riesgoLadera(f.real, f.I) * p + riesgoLadera(f.decoy, f.I) * (1 - p); };

// Probabilidad (0-1) de que cada casilla sufra daños si llegan estos desastres con intensidad I.
export function riskFor(types, fuerza) {
  let I = fuerza;   // (v16: con «escarmentados», cada desastre puede llegar con menos fuerza)
  const fuentes = Array.from({length: N}, () => []);
  const sumarFuente = (sub) => { for (let i = 0; i < N; i++) if (sub[i] > 0) fuentes[i].push(sub[i]); };
  const nuevaSub = () => {
    const sub = new Array(N).fill(0);
    const add = (i, p) => { if (BUILD.has(T(i).t)) sub[i] = 1 - (1 - sub[i]) * (1 - clamp(p, 0, 1)); };
    return {sub, add};
  };
  // Las mismas reglas que waterFlood (desastres.js): el terraplén frena y empuja río abajo, los sacos
  // protegen y tapan el agujero, y las ruinas (50 %) y el solar (100 %) dejan pasar el agua detrás.
  // DB-05: el dique barato puede ceder (DIQUE_BARATO_CEDE): cuenta a medias.
  // v17: primero la probabilidad de que el agua llegue a cada casilla y después, una sola vez por riada o
  // temporal, los sacos (que el jefe puede llevarse) y las bombas (que salvan los primeros edificios).
  const arrastre = tiene('escalonado') ? 0 : DIQUE_ARRASTRE;   // T-19: dique escalonado
  const m = jefeMod();
  const sacos = G.tiles.map(x => x.sacos ? 1 : 0);   // probabilidad de que los sacos sigan ahí (el primer golpe de agua los gasta)
  const water = (src, p0, river, add) => {
    let carry = 0, arriba = false;
    const agua = new Array(N).fill(0), orden = [];
    const moja = (i, p) => { if (!agua[i]) orden.push(i); agua[i] = 1 - (1 - agua[i]) * (1 - clamp(p, 0, 1)); };
    for (const s of src) {
      const cede = T(s).dique && !river && m.escolleraCede ? m.escolleraCede : (T(s).dique && river && m.diqueCede ? m.diqueCede : (T(s).dique && T(s).cheap && !tiene('granPresa') ? DIQUE_BARATO_CEDE : 0));
      if (T(s).dique && !cede) { if (river) carry += p0 * arrastre; arriba = river && tiene('escalonado'); continue; }
      if (arriba) { arriba = false; continue; }   // T-19: el dique escalonado frena también el tramo siguiente
      arriba = false;
      if (cede && river) carry += p0 * arrastre * (1 - cede);
      const pt = Math.min(0.9, p0 + carry) * (cede || 1); if (river) carry *= 0.5;
      nb4(s).forEach(n => {
        const tt = T(n).t;
        if (tt === 'R' || tt === 'M') return;
        if (tt === TERRAPLEN) { if (river) carry += p0 * TERRAPLEN_ARRASTRE; return; }
        moja(n, pt);
        // (jefe «la riada del siglo»: el agua llega una casilla más lejos)
        if (m.dosCasillas && !T(n).sacos) { const j = detras(s, n); if (j != null && T(j).t !== TERRAPLEN && !T(j).sacos) {
          moja(j, pt * m.dosCasillas);
          if (m.tresCasillas) { const j2 = detras(n, j); if (j2 != null && T(j2).t !== TERRAPLEN && !T(j2).sacos) moja(j2, pt * m.dosCasillas * m.tresCasillas); }
        } }
        let de = s, cur = n, p = pt;
        while ((T(cur).t === RUINAS || T(cur).t === SOLAR) && !T(cur).sacos) {
          const j = detras(de, cur);
          if (j == null || T(j).t === TERRAPLEN) break;
          p *= PASA_AGUA[T(cur).t];
          moja(j, p);
          de = cur; cur = j;
        }
      });
    }
    let van = [1];   // van[k] = probabilidad de que ya se hayan inundado k edificios (para las bombas)
    orden.filter(i => BUILD.has(T(i).t)).forEach(i => {
      const p = agua[i] * (1 - sacos[i] * (1 - (m.sacosCeden || 0)));
      sacos[i] *= 1 - agua[i];
      if (!tiene('bomba')) { add(i, p); return; }
      add(i, p * (1 - van.slice(0, BOMBAS_SALVAN).reduce((s, v) => s + v, 0)));
      const nd = new Array(van.length + 1).fill(0); van.forEach((v, k) => { nd[k] += v * (1 - p); nd[k + 1] += v * p; }); van = nd;
    });
  };
  const riadaSrc = () => town().river, marSrc = () => G.tiles.map((x, i) => x.t === 'M' ? i : -1).filter(i => i >= 0);
  const pRiada = () => riadaP(I, town().riadaMult, false, peligro()) * presa(), pMar = () => temporalP(I, false, peligro()) * presa();
  types.forEach(k => {
    I = intensidadDe(k, fuerza);
    const {sub, add} = nuevaSub();
    if (k === 'riada') water(riadaSrc(), pRiada(), true, add);
    if (k === 'temporal') water(marSrc(), pMar(), false, add);
    if (k === 'incendio') {
      simularFuego(I, secoCon(types)).p.forEach((p, i) => add(i, p));
    }
    if (k === 'tormenta') {
      const bs = G.tiles.map((x, i) => BUILD.has(x.t) ? i : -1).filter(i => i >= 0);
      const p = Math.min(1, (rayosTormenta(I, peligro()) + (m.rayos || 0)) / bs.length);
      // T-19: con el mapa fino, la meteoróloga sabe qué edificios alcanzará la tormenta
      const fino = G.alc === 'meteorologa' && tiene('mapaFino') ? new Set(blancosTormenta(I)) : null;
      const pDe = (i) => fino ? (fino.has(i) ? 1 : 0) : p;
      // T-21: un pararrayos casi gastado puede quemarse en mitad de la tormenta. Se compara cuántos
      // rayos caerán en la zona que cubren los pararrayos de esta casilla con los que aún aguantan.
      bs.forEach(i => {
        const cubren = G.tiles.map((x, j) => x.rayo && cheb(i, j) <= 1 ? j : -1).filter(j => j >= 0);
        if (!cubren.length) { add(i, pDe(i)); return; }
        const zonaB = bs.filter(b => cubren.some(j => cheb(b, j) <= 1));
        const quedan = cubren.reduce((s, j) => s + aguantePararrayos() - (T(j).cargas || 0), 0);
        const esperados = zonaB.reduce((s, b) => s + pDe(b), 0);
        if (esperados > quedan) add(i, pDe(i) * (1 - quedan / esperados));
      });
    }
    if (k === 'alud') {
      const pT = probAlud(I), cols = {};
      G.NIEVE.forEach(i => { const c = i % 7; if (cols[c] === undefined || i < cols[c]) cols[c] = i; });
      // (con el gran alud, cada muro deja pasar el alud con probabilidad muroCede)
      const pasa = m.muroCede || 0;
      Object.values(cols).forEach(s => {
        let p = pT, alcanzados = 0;
        if (T(s).muro) { p *= pasa; if (!p) return; }
        for (let j = s + 7; j < N; j += 7) {
          const x = T(j);
          if (x.t === 'S') { if (x.muro) { p *= pasa; if (!p) return; } continue; }
          if (x.muro) { p *= pasa; if (!p) return; continue; }
          if (x.t === 'B') { p *= pasa; if (!p) return; continue; }
          if (BUILD.has(x.t)) { add(j, p); if (alcanzados++ || !m.alcanzaDos) return; p *= m.alcanzaDos; }
        }
      });
    }
    sumarFuente(sub);
  });
  const slide = G.SLIDE.filter(i => BUILD.has(T(i).t)), ch = riesgoLadera(types, fuerza);
  if (ch > 0) {
    const {sub, add} = nuevaSub(), kk = Math.min(slide.length, deslizamientoCasillas(fuerza));
    slide.forEach(i => add(i, ch * kk / slide.length));
    sumarFuente(sub);
  }
  // El contrafuerte absorbe los primeros golpes (1, o 2 con el contrafuerte doble de T-19): sólo se daña
  // si recibe más golpes que esos en el mismo impacto.
  return fuentes.map((fs, i) => {
    if (!fs.length) return 0;
    // (y la casa evacuada con casas tapiadas, otro golpe más)
    const aguanta = golpesContra(T(i)) + (T(i).t === 'C' && T(i).evac && tiene('casasTapiadas') ? 1 : 0) + (T(i).t === 'C' && T(i).solera ? 1 : 0);
    let dist = [1];   // dist[k] = probabilidad de recibir k golpes
    fs.forEach(p => { const nd = new Array(dist.length + 1).fill(0); dist.forEach((v, k) => { nd[k] += v * (1 - p); nd[k + 1] += v * p; }); dist = nd; });
    return clamp(dist.slice(aguanta + 1).reduce((s, v) => s + v, 0), 0, 1);
  });
}

// El riesgo «habitual» de cada casilla en el próximo desastre, sin previsión: la media de los
// desastres del pueblo según lo a menudo que salen. Lo usa el evento del refugio lleno (entre
// desastres todavía no hay parte del observatorio, y no se puede dar pistas del calendario).
export function riesgoHabitual() {
  const pool = town().pool, I = G.schedule[Math.min(G.idx, G.schedule.length - 1)].I;
  let tot = 0; const acc = new Array(N).fill(0);
  for (const k in pool) { tot += pool[k]; riskFor([k], I).forEach((v, i) => { acc[i] += v * pool[k]; }); }
  return acc.map(v => v / tot);
}

// Mezcla el riesgo del desastre real y del señuelo según la precisión de la previsión.
export function riskMap() {
  const f = G.fc, a = riskFor(f.real, f.I), b = riskFor(f.decoy, f.I), p = f.pReal / 100;
  return a.map((v, i) => v * p + b[i] * (1 - p));
}

// ¿Hay agua (río o mar) justo al otro lado de la vecina k de la casilla i?
const n2 = (i, k, agua) => nb4(k).some(j => j !== i && j - k === k - i && T(j).t === agua && detras(j, k) === i);

// ¿Y dos casillas más allá, siguiendo la misma dirección? (v19)
const terceraFila = (i, k) => { const a = detras(i, k), b = a == null ? -1 : 2 * a - k; return a != null && nb4(a).includes(b) && ['R', 'M'].includes(T(b).t); };

// Qué le puede pasar a la casilla i: lista de [gravedad, texto].
export function tileRisks(i) {
  const x = T(i), n = nb4(i), out = [];
  const nearRiver = n.some(j => T(j).t === 'R'), nearSea = n.some(j => T(j).t === 'M');
  const nearFire = n.some(j => ['B','P'].includes(T(j).t));
  const rayoCover = G.tiles.some((u, j) => u.rayo && cheb(i, j) <= 1);
  if (x.t === 'B') out.push(['bad', t('riesgos.B1')], ['warn', t('riesgos.B2')]);
  if (x.t === 'P') out.push(['warn', t('riesgos.P')]);
  if (x.t === 'L') {
    out.push(['warn', t('riesgos.L1', {n: G.res.riesgo})]);
    // v17: la probabilidad de verdad con cada desastre del pueblo que puede moverla (sin mirar el calendario)
    const I = G.fc ? G.fc.I : 1, lista = ['riada', 'temporal', 'tormenta', 'alud', 'incendio'].filter(k => town().pool[k])
      .map(k => t('desastres.' + k + '.nombre').toLowerCase() + ' ' + Math.round(riesgoLadera([k], I) * 100) + '%');
    out.push(hayBajoLadera() ? ['bad', t('riesgos.L3', {lista: lista.join(', ')})] : ['info', t('riesgos.L4')], ['info', t('riesgos.L2')]);
  }
  if (x.t === 'S') out.push(['bad', t('riesgos.S1')], ['info', t(x.muro ? 'riesgos.S2muro' : 'riesgos.S2')], ...(jefeMod().muroCede ? [['warn', t('riesgos.muroCede', {n: Math.round(10 * (1 - jefeMod().muroCede))})]] : []));
  if (x.t === 'R') {
    const pos = town().river.indexOf(i);
    out.push(['warn', t('riesgos.R')]);
    if (pos >= 0) out.push(['info', t('riesgos.Rtramo', {pos: pos + 1, total: town().river.length})]);
  }
  if (x.t === 'M') out.push(['warn', t('riesgos.M')]);
  if (BUILD.has(x.t)) {
    if (x.contra) out.push(['good', t('riesgos.contrafuerte', {n: golpesContra(x), s: pl(golpesContra(x))})]);
    if (nearRiver) out.push(['bad', t('riesgos.cercaRio')]);
    if (nearSea) out.push(['bad', t('riesgos.cercaMar')]);
    // v18: segunda fila, donde el agua llega a veces (Villarrío, Arrieta y algunos jefes)
    if (!nearRiver && !nearSea && jefeMod().dosCasillas && n.some(k => ['R', 'M'].some(a => n2(i, k, a)))) out.push(['warn', t('riesgos.segundaFila')]);
    else if (!nearRiver && !nearSea && jefeMod().tresCasillas && n.some(k => terceraFila(i, k))) out.push(['warn', t('riesgos.terceraFila')]);
    if (nearFire) out.push(['warn', t('riesgos.cercaFuego')]);
    if (G.SLIDE.includes(i)) out.push(['bad', t('riesgos.bajoLadera')]);
    if (G.NIEVE.length) { const c = i % 7; if (G.NIEVE.some(s => s % 7 === c && s < i)) out.push(['warn', t('riesgos.cercaAlud')], ...(jefeMod().alcanzaDos ? [['warn', t(jefeMod().alcanzaDos === 1 ? 'riesgos.aludDosSiempre' : 'riesgos.aludDos')]] : [])); }
    out.push(rayoCover ? ['good', t('riesgos.rayoProtegido')] : ['warn', t('riesgos.rayoRiesgo')]);
  }
  // v17: lo que más hace perder, dicho donde toca
  if (x.t === 'C' && familias(x) > 0) out.unshift(x.evac ? ['good', t('riesgos.casaEvacuada')]
    : ['bad', t(moralCasaDanada() ? 'riesgos.casaHabitada' : 'riesgos.casaHabitadaSinMoral', {n: vecinosCasaDanada(), s: pl(vecinosCasaDanada()), moral: moralCasaDanada()})]);
  if (x.t === 'X' || x.t === 'Q') out.push(['good', t('riesgos.noArde')]);
  // T-12: la escalera de la casa y el agua que pasa por ruinas y solares
  if (x.t === 'C' && x.dmg) {
    const fam = familias(x);
    const dest = elegirAcogida(i);
    out.push(['bad', fam && x.propia ? (dest != null ? t('riesgos.aRuinasAcogida', {lugar: nombreCasa(dest)}) : t('riesgos.aRuinasSinSitio')) : t('riesgos.aRuinas')]);
  } else if (x.t === 'C' && familias(x) >= FAMILIAS_POR_CASA) out.push(['bad', t('riesgos.casaLlena')]);
  if (x.t === RUINAS) out.push(['bad', x.acogidaEn != null ? t('riesgos.aSolarFamilia', {lugar: nombreCasa(x.acogidaEn)}) : t('riesgos.aSolar')]);
  if (x.t === RUINAS || x.t === SOLAR) {
    const pasa = pasaAgua(i);
    if (pasa.length) out.push(['warn', t(x.t === RUINAS ? 'riesgos.pasaMitad' : 'riesgos.pasaTodo', {destino: pasa.map(j => tileNameCorto(j)).join(t('ui.y'))})]);
    else if (nearRiver || nearSea) out.push(['info', t('riesgos.pasaNada')]);
  }
  if (x.t === TERRAPLEN) out.push(['good', t('riesgos.terraplen')]);
  return out;
}

// A qué casillas puede pasar el agua desde las ruinas o el solar i (si llega desde el río o el mar).
export function pasaAgua(i) {
  const out = [];
  nb4(i).forEach(s => { const tt = T(s).t; if (tt !== 'R' && tt !== 'M') return; const j = detras(s, i); if (j != null && T(j).t !== TERRAPLEN && !out.includes(j)) out.push(j); });
  return out;
}
const tileNameCorto = (j) => T(j).t === 'C' ? nombreCasa(j) : (['A','G','O','W','U','V'].includes(T(j).t) ? t('nombres.' + T(j).t) : t('casillas.' + T(j).t + '.nombre').toLowerCase());

// En qué estado está la casilla i: lista de {text, bad}.
export function tileState(i) {
  const x = T(i), s = [];
  if (x.dmg) s.push({text: t('estado.danado'), bad: true});
  if (x.contra) s.push({text: t('estado.contrafuerte', {n: golpesContra(x), s: pl(golpesContra(x))})});
  if (x.reforzada) s.push({text: t('estado.granjaReforzada')});
  if (x.dique) s.push({text: x.t === 'M' ? t('estado.escollera') : t(x.cheap ? 'estado.diqueBarato' : 'estado.dique')});
  if (x.sacos) s.push({text: t('estado.sacos')});
  if (tratoActivo() && tratoActivo().casa === i) s.push({text: t('estado.trato')});
  if (x.t === 'C' && x.solera) s.push({text: t('estado.solera')});
  if (x.rayo && tiene('cobre')) s.push({text: t('estado.pararrayosCobre')});
  else if (x.rayo) { const n = aguantePararrayos() - (x.cargas || 0); s.push({text: t('estado.pararrayos', {n, rayos: n === 1 ? 'rayo' : 'rayos'})}); }
  if (x.muro) s.push({text: t('estado.muro')});
  if (x.evac) s.push({text: costeRefugio(x) ? t('estado.refugioCoste', {n: costeRefugio(x)}) : t('estado.refugioPagado')});
  if (x.t === REFUGIO) s.push({text: t('estado.plazas', {n: plazasUsadas(), total: plazasRefugio()})});
  for (const k in G.WORK) if (G.WORK[k] === i && G.alloc[k].length) s.push({text: t('estado.trabajando', {n: G.alloc[k].length})});
  if (x.t === 'C') { const f = familias(x); s.push(f ? {text: t('estado.familias', {n: f, s: f > 1 ? 's' : ''}), bad: f >= FAMILIAS_POR_CASA} : {text: t('estado.vacia')}); }
  if (x.t === RUINAS) s.push(x.acogidaEn != null ? {text: t('estado.acogidaEn', {lugar: nombreCasa(x.acogidaEn)})} : {text: t('estado.familiaIda'), bad: true});
  if (x.t === 'C' && familias(x) > 0 && !x.evac) {   // v17; v18: con radar o con observatorio, el pueblo puede estar avisado
    const n = vecinosCasaDanada(G.perks.radar > 0);
    s.push({text: obsOk() && !G.perks.radar && n > 1 ? t('estado.siSeDanaAviso', {n, m: n - 1}) : t('estado.siSeDana', {n, s: pl(n)})});
  }
  const who = G.workers.filter(w => w.home === i && !w.gone).map(w => w.name);
  if (who.length) s.push({text: t('estado.viven', {nombres: who.join(', ')})});
  return s;
}
