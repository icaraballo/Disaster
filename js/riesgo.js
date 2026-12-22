// El mapa de riesgo (probabilidad de daño de cada edificio según la previsión) y la ficha de
// cada casilla (qué le puede pasar, en qué estado está). Sin pantalla.
// Usa los mismos números que los desastres (data/balance.js).
import { BUILD, N } from '../data/casillas.js';
import { SLIDE_MULT } from '../data/desastres.js';
import { DIQUE_ARRASTRE, DIQUE_BARATO_CEDE, TERRAPLEN_ARRASTRE, PASA_AGUA, FAMILIAS_POR_CASA, riadaP, temporalP, aludP, deslizamientoP, deslizamientoCasillas, rayosTormenta, focosIncendio, PARARRAYOS_AGUANTA } from '../data/balance.js';
import { clamp, nb4, cheb, pl } from './util.js';
import { G, T, town, peligro, healthy, tiene, blancosTormenta, jefeMod, golpesContra, intensidadDe, tratoActivo } from './estado.js';
import { detras, aguantePararrayos, presa, presaSujeta } from './desastres.js';
import { RUINAS, SOLAR, TERRAPLEN, REFUGIO, familias, elegirAcogida, nombreCasa, plazasUsadas, plazasRefugio, costeRefugio } from './casas.js';
import { REFUGIO_PLAZAS } from '../data/balance.js';
import { t } from './i18n.js';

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
  // DB-05: el dique barato puede ceder (DIQUE_BARATO_CEDE): cuenta a medias. sinSacos: como si no
  // hubiera sacos (para riada + temporal a la vez, donde el primer golpe se los lleva).
  const arrastre = tiene('escalonado') ? 0 : DIQUE_ARRASTRE;   // T-19: dique escalonado
  const m = jefeMod();
  const water = (src, p0, river, add, sinSacos) => {
    let carry = 0, arriba = false;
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
        if (T(n).sacos && !sinSacos) { if (m.sacosCeden) add(n, pt * m.sacosCeden); return; }   // (jefes de agua: los sacos pueden ceder)
        add(n, pt);
        // (jefe «la riada del siglo»: el agua llega una casilla más lejos)
        if (m.dosCasillas) { const j = detras(s, n); if (j != null && T(j).t !== TERRAPLEN && !T(j).sacos) add(j, pt * m.dosCasillas); }
        let de = s, cur = n, p = pt;
        while (T(cur).t === RUINAS || T(cur).t === SOLAR) {
          const j = detras(de, cur);
          if (j == null || T(j).t === TERRAPLEN) break;
          p *= PASA_AGUA[T(cur).t];
          if (T(j).sacos) break;
          add(j, p);
          de = cur; cur = j;
        }
      });
    }
  };
  const riadaSrc = () => town().river, marSrc = () => G.tiles.map((x, i) => x.t === 'M' ? i : -1).filter(i => i >= 0);
  const pRiada = () => riadaP(I, town().riadaMult, false, peligro()) * presa(), pMar = () => temporalP(I, false, peligro()) * presa();
  types.forEach(k => {
    I = intensidadDe(k, fuerza);
    const {sub, add} = nuevaSub();
    if (k === 'riada') water(riadaSrc(), pRiada(), true, add);
    if (k === 'temporal') water(marSrc(), pMar(), false, add);
    if (k === 'incendio') {
      const f = (G.dry || types.includes('sequia') || types.includes('ola') ? 1.3 : 1) * (healthy('bombero') ? 0.8 : 1) * (G.perks.bomberos ? 0.7 : 1);
      const focos = focosIncendio(I, peligro()) + (m.focos || 0);
      // Sin bosques, el fuego empieza en los prados (como en desastres.js), que arden menos (DB-05).
      const fuente = G.tiles.some(u => u.t === 'B') ? 'B' : 'P', fF = fuente === 'B' ? 1 : 0.3 / 0.7;
      G.tiles.forEach((x, b) => {
        if (!BUILD.has(x.t)) return;
        const multG = (x.t === 'G' && x.reforzada ? 0.2 / 0.45 : 1) * fF;
        G.tiles.forEach((u, j) => { if (u.t !== fuente) return; const d = cheb(b, j); if (d === 1) add(b, 0.18 * focos * f * multG); else if (d === 2) add(b, 0.07 * focos * f * multG); });
      });
    }
    if (k === 'tormenta') {
      const bs = G.tiles.map((x, i) => BUILD.has(x.t) ? i : -1).filter(i => i >= 0);
      const p = Math.min(0.95, (rayosTormenta(I, peligro()) + (m.rayos || 0)) / bs.length);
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
      const pT = m.aludTodas ? 1 : aludP(I, G.res.riesgo, peligro()), cols = {};
      G.NIEVE.forEach(i => { const c = i % 7; if (cols[c] === undefined || i < cols[c]) cols[c] = i; });
      // (con el gran alud, cada muro deja pasar el alud con probabilidad muroCede)
      const pasa = m.muroCede || 0;
      Object.values(cols).forEach(s => {
        let p = pT;
        if (T(s).muro) { p *= pasa; if (!p) return; }
        for (let j = s + 7; j < N; j += 7) {
          const x = T(j);
          if (x.t === 'S') { if (x.muro) { p *= pasa; if (!p) return; } continue; }
          if (x.muro) { p *= pasa; if (!p) return; continue; }
          if (x.t === 'B') { p *= pasa; if (!p) return; continue; }
          if (BUILD.has(x.t)) { add(j, p); return; }
        }
      });
    }
    sumarFuente(sub);
  });
  I = Math.max(...types.map(k => intensidadDe(k, fuerza)));
  // Riada y temporal a la vez: el primer golpe de agua se lleva los sacos y el segundo daña (DB-05).
  if (types.includes('riada') && types.includes('temporal')) {
    const a = nuevaSub(), b = nuevaSub(), {sub, add} = nuevaSub();
    water(riadaSrc(), pRiada(), true, a.add, true);
    water(marSrc(), pMar(), false, b.add, true);
    for (let i = 0; i < N; i++) if (T(i).sacos && a.sub[i] > 0 && b.sub[i] > 0) add(i, a.sub[i] * b.sub[i]);
    sumarFuente(sub);
  }
  const slide =G.SLIDE.filter(i => BUILD.has(T(i).t)); // como en startImpact: ruinas y solares no cuentan
  if (slide.length && !presaSujeta()) {
    const {sub, add} = nuevaSub();
    const mult = Math.max(...types.map(k => SLIDE_MULT[k]));
    const ch = deslizamientoP(G.res.riesgo, mult, I, peligro()), kk = Math.min(slide.length, deslizamientoCasillas(I));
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

// Qué le puede pasar a la casilla i: lista de [gravedad, texto].
export function tileRisks(i) {
  const x = T(i), n = nb4(i), out = [];
  const nearRiver = n.some(j => T(j).t === 'R'), nearSea = n.some(j => T(j).t === 'M');
  const nearFire = n.some(j => ['B','P'].includes(T(j).t));
  const rayoCover = G.tiles.some((u, j) => u.rayo && cheb(i, j) <= 1);
  if (x.t === 'B') out.push(['bad', t('riesgos.B1')], ['warn', t('riesgos.B2')]);
  if (x.t === 'P') out.push(['warn', t('riesgos.P')]);
  if (x.t === 'L') out.push([G.res.riesgo >= 30 ? 'bad' : 'warn', t('riesgos.L1', {n: G.res.riesgo})], ['info', t('riesgos.L2')]);
  if (x.t === 'S') out.push(['bad', t('riesgos.S1')], ['info', t(x.muro ? 'riesgos.S2muro' : 'riesgos.S2')]);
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
    if (nearFire) out.push(['warn', t('riesgos.cercaFuego')]);
    if (G.SLIDE.includes(i)) out.push(['bad', t('riesgos.bajoLadera')]);
    if (G.NIEVE.length) { const c = i % 7; if (G.NIEVE.some(s => s % 7 === c && s < i)) out.push(['warn', t('riesgos.cercaAlud')]); }
    out.push(rayoCover ? ['good', t('riesgos.rayoProtegido')] : ['warn', t('riesgos.rayoRiesgo')]);
  }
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
  const who = G.workers.filter(w => w.home === i && !w.gone).map(w => w.name);
  if (who.length) s.push({text: t('estado.viven', {nombres: who.join(', ')})});
  return s;
}
