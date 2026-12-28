// Los desastres y su impacto sobre el mapa. Sin pantalla: cada desastre añade «sucesos»
// ({text, kind, tiles}) a una lista que la vista va enseñando poco a poco.
import { BUILD } from '../data/casillas.js';
import { SLIDE_MULT } from '../data/desastres.js';
import { DIQUE_ARRASTRE, DIQUE_BARATO_CEDE, TERRAPLEN_ARRASTRE, PASA_AGUA, VECINOS_CASA_DANADA, MORAL_DANO_CASA, MORAL_DANO_EDIFICIO,
  GRANJA_REFORZADA_MORAL, GRANJA_REFORZADA_SEQUIA, GRANJA_REFORZADA_PLAGA,
  desanimados, riadaP, temporalP, aludP, deslizamientoP, deslizamientoCasillas, rayosTormenta, focosIncendio, PARARRAYOS_AGUANTA,
  BOMBAS_SALVAN, MANTENIMIENTO_DINERO, MANTENIMIENTO_LADERA, PRESA_MUROS, HERRERIA_AGUANTA, HORMIGON_MORAL, AGRADECIDOS_MORAL, COCINA_COMIDA, COCINA_MORAL,
  FERIA_MORAL, FERIA_DINERO, MODELO_FACTOR, MECENAZGO_CADA, MECENAZGO_MORAL, MECENAZGO_TOPE, AGRADECIDOS_COMIDA, CUIDADOS_CASAS,
  PRESTAMO_CUOTA, PRESTAMO_IMPAGO_MORAL, HUERTA_MORAL, PRESA_FACTOR, ABUNDANCIA_VECINOS } from '../data/balance.js';
// T-19, gran presa (maestra de la ingeniera): riadas y temporales inundan la mitad y el dique barato no cede.
export const presa = () => (tiene('granPresa') ? PRESA_FACTOR : 1) * (jefeMod().agua || 1);   // (y el jefe, más agua)
// (y con 2 muros en la ladera, ya no hay deslizamientos)
export const presaSujeta = () => tiene('granPresa') && G.LADERA.filter(i => T(i).muro).length >= PRESA_MUROS;
// (T-19: con el hospital de campaña de la enfermera, una casa dañada sin evacuar pierde 1 vecino menos)
// (v18: el pueblo está avisado con radar, o si hay observatorio sano y el parte acierta: también se marcha uno menos)
export const avisados = () => !!G.fc && (G.perks.radar > 0 || (G.fc.acierta && obsOk()));
export const vecinosCasaDanada = (conAviso) => VECINOS_CASA_DANADA - (tiene('hospitalCampana') ? 1 : 0) - (conAviso ? 1 : 0);   // con las dos cosas, nadie
// (y con el hospital comarcal, maestra, la casa dañada no baja la moral)
export const moralCasaDanada = () => tiene('hospitalComarcal') ? 0 : MORAL_DANO_CASA;
import { RI, shuffle, pick } from './azar.js';
import { cap, clamp, nb4, cheb, ao, pl } from './util.js';
import { COLS, N } from '../data/casillas.js';
import { RUINAS, SOLAR, TERRAPLEN, REFUGIO, familias, aRuinas, finDeImpacto, fotoInicio, nombreCasa, cobrarRefugio, vaciarRefugio, plazasLibres, evacuarCasa } from './casas.js';
import { G, T, town, peligro, aytoIdx, aytoDown, aljibeOk, granjasReforzadasOk, obsOk, healthy, ofName, tiene, nSanos, blancosTormenta, jefe, jefeMod, golpesContra, topeLadera, intensidadDe } from './estado.js';
import { riskFor } from './riesgo.js';
import { evaluarTrato } from './tratos.js';
import { TRUEQUE_COMIDA, DANAN } from '../data/tratos.js';
import { HERIDO_DINERO, HERIDO_MORAL, SILOS_CADA, SILOS_TOPE, MORAL_SEQUIA, MORAL_OLA, MORAL_PLAGA, OLA_HERIDOS, FOCOS_PRADO } from '../data/balance.js';

// T-19: lo que aguanta un pararrayos (con la herrería, un rayo más) y las médicas que cuentan (como mucho 2).
// (v16: los de cobre no se queman nunca)
export const aguantePararrayos = () => tiene('cobre') ? Infinity : PARARRAYOS_AGUANTA + (tiene('herreria') ? HERRERIA_AGUANTA : 0);
const medicas = () => Math.min(2, nSanos('medico'));
import { t } from './i18n.js';

function tileName(i) {
  const x = T(i);
  if (x.t === 'C') return nombreCasa(i);
  if (x.t === RUINAS) return t('nombres.U');
  if (x.t === SOLAR) return t('nombres.V');
  if (x.t === REFUGIO) return t('nombres.H');
  return ['A','G','O','W'].includes(x.t) ? t('nombres.' + x.t) : t('nombres.otra');
}
const save = (k, n) => { G.stats.saves[k] = (G.stats.saves[k] || 0) + (n || 1); };

// Daña la casilla i. Devuelve los sucesos que cuenta el parte. (Exportada para los tests.)
export function damage(i, cause, ctx) {
  const x = T(i), r = G.res, nm = tileName(i), out = [];
  if (ctx.vecinos == null) ctx.vecinos = vecinosCasaDanada(avisados());   // se fija al empezar: el observatorio puede caer a mitad
  if ((cause === 'agua' || cause === 'mar') && x.sacos) {
    x.sacos = false;
    // (jefes de agua: el agua puede llevarse los sacos)
    if (jefeMod().sacosCeden && RI() < jefeMod().sacosCeden) out.push({text:t('log.sacosCeden', {lugar: nm}), kind:'bad', tiles:[[i,'dmg']]});
    else { save('sacos'); return [{text:t('log.sacos', {lugar: nm}), kind:'good', tiles:[[i,'ok']]}]; }
  }
  // T-19: las bombas de achique salvan los primeros edificios inundados de cada riada o temporal
  if ((cause === 'agua' || cause === 'mar') && tiene('bomba') && ctx.bombas > 0) { ctx.bombas--; save('bomba'); return [{text:t('log.bomba', {lugar: nm}), kind:'good', tiles:[[i,'ok']]}]; }
  // T-19, casas tapiadas (enfermera): una casa evacuada aguanta el primer golpe de cada desastre
  if (x.t === 'C' && x.evac && tiene('casasTapiadas') && !(ctx.tapiadas ||= new Set()).has(i)) {
    ctx.tapiadas.add(i); save('evacuar');
    return [{text:t('log.tapiada', {lugar: nm}), kind:'good', tiles:[[i,'ok']]}];
  }
  // v16, casa con solera: la casa que salvaste en un trato aguanta el primer golpe de cada desastre
  if (x.t === 'C' && x.solera && !(ctx.solera ||= new Set()).has(i)) {
    ctx.solera.add(i); save('solera');
    return [{text:t('log.solera', {lugar: nm}), kind:'good', tiles:[[i,'ok']]}];
  }
  if (x.contra) {
    // T-19: el contrafuerte doble aguanta 2 golpes (x.contra = golpes que le quedan); el hormigón da moral
    const queda = golpesContra(x) - 1; x.contra = queda > 0 ? queda : false; save('contrafuerte');
    const out = [{text:t(queda > 0 ? 'log.contrafuerteQueda' : 'log.contrafuerte', {lugar: nm}), kind:'good', tiles:[[i,'ok']], contra:[i, queda]}];
    if (tiene('hormigon')) { r.moral = clamp(r.moral + HORMIGON_MORAL, 0, 100); out.push({text:t('log.hormigon', {n: HORMIGON_MORAL}), kind:'good'}); }
    return out;
  }
  const already = x.dmg; x.dmg = true; ctx.dmg++; (ctx.golpeadas ||= new Set()).add(i); G.stats.cause[cause] = (G.stats.cause[cause] || 0) + 1;
  if (x.t === 'C') {
    const fam = familias(x);
    if (x.evac) {
      // la familia está en el refugio: nadie herido y no baja la moral
      save('evacuar');
      out.push({text:t('log.evacuada', {lugar: cap(nm)}), kind:'warn', tiles:[[i,'dmg']]});
    } else {
      if (!already && fam) {
        const her = G.perks.radar > 0 ? 0 : Math.max(0, 2 - medicas() - (G.alc === 'enfermera' ? 1 : 0));
        r.heridos += her; r.moral = clamp(r.moral - moralCasaDanada(), 0, 100); r.pop -= ctx.vecinos;
        out.push({text:t(ctx.vecinos ? 'log.casaDanada' : 'log.casaDanadaNadie', {lugar: cap(nm), heridos: her ? t('log.heridosComa', {n: her, s: pl(her)}) : '', moral: moralCasaDanada(), n: ctx.vecinos, s: pl(ctx.vecinos), van: ctx.vecinos > 1 ? 'n' : ''}), kind:'bad', tiles:[[i,'dmg']]});
      } else if (!already) out.push({text:t('log.casaDanadaVacia', {lugar: cap(nm)}), kind:'bad', tiles:[[i,'dmg']]});
      // (v18: con radar, la alarma llega a tiempo y nadie resulta herido en su casa)
      if (!(G.perks.radar > 0)) G.workers.filter(w => w.home === i && !w.gone && !w.temp).forEach(w => {
        if (medicas() && w.of !== 'medico' && RI() < 1 - Math.pow(0.5, medicas())) { out.push({text:t('log.medicoEvita', {nombre: w.name, a: ao(w)}), kind:'good'}); return; }
        if (w.inj && !tiene('hospitalCampana')) { w.gone = true; out.push({text:t('log.heridoOtraVez', {nombre: w.name, oficio: ofName(w), a: ao(w)}), kind:'bad'}); }
        else { w.inj = 1; out.push({text:t('log.heridoCasa', {nombre: w.name, oficio: ofName(w), a: ao(w)}), kind:'bad'}); }
      });
    }
    // dañada y golpeada otra vez: pasa a ruinas (un solo escalón)
    if (already) aRuinas(i, out);
    return out;
  }
  if (!already) r.moral = clamp(r.moral - MORAL_DANO_EDIFICIO, 0, 100);
  if (x.t === REFUGIO) { out.push({text:t('log.refugioDanado'), kind:'cascade', tiles:[[i,'dmg']]}); vaciarRefugio(out); return out; }
  if (x.t === 'A') return [{text:t('log.aytoSinLuz'), kind:'cascade', tiles:[[i,'dmg']]}];
  if (x.t === 'G') return [{text:t('log.granjaDanada'), kind:'cascade', tiles:[[i,'dmg']]}];
  if (x.t === 'W') return [{text:t('log.aljibeDanado'), kind:'cascade', tiles:[[i,'dmg']]}];
  return [{text:t('log.obsDanado'), kind:'cascade', tiles:[[i,'dmg']]}];
}

// La casilla de detrás de n, siguiendo la dirección del agua (de s a n). null si se sale del mapa
// o si es río o mar.
export function detras(s, n) {
  const d = n - s, j = n + d;
  if (j < 0 || j >= N) return null;
  if ((d === 1 || d === -1) && Math.floor(j / COLS) !== Math.floor(n / COLS)) return null;
  const tt = G.tiles[j].t;
  return tt === 'R' || tt === 'M' ? null : j;
}

// Agua que sale del cauce (río) o de la costa (mar) hacia las casillas de al lado. Las ruinas y los
// solares dejan pasar el agua a la casilla de detrás (T-12 §B.3); el terraplén la frena.
function waterFlood(srcList, p0, cause, ev, ctx, isRiver) {
  // T-19: con el dique escalonado de la ingeniera, el dique no empuja el agua río abajo
  const arrastre = tiene('escalonado') ? 0 : DIQUE_ARRASTRE;
  ctx.bombas = BOMBAS_SALVAN;
  let carry = 0, arriba = false; const flooded = new Set(), held = [], failed = [], rotos = [], tapados = [], frena = new Set(), pasa = [];
  // el agua llega a la casilla n desde s: se inunda y, si son ruinas o un solar, puede seguir
  const m = jefeMod();
  const llega = (s, n) => {
    flooded.add(n);
    // T-19, jefe «la riada del siglo»: el agua llega una casilla más lejos
    // (v18: unos sacos en la primera casilla la cortan ahí)
    if (m.dosCasillas && !T(n).sacos && RI() < m.dosCasillas) { const j = detras(s, n); if (j != null && T(j).t !== TERRAPLEN && !T(j).sacos) {
      flooded.add(j);
      // v19: y a veces, otra más
      if (m.tresCasillas && RI() < m.tresCasillas) { const j2 = detras(n, j); if (j2 != null && T(j2).t !== TERRAPLEN && !T(j2).sacos) flooded.add(j2); }
    } }
    let de = s, cur = n;
    while (T(cur).t === RUINAS || T(cur).t === SOLAR) {
      if (T(cur).sacos) { T(cur).sacos = false; tapados.push(cur); return; }
      if (RI() >= PASA_AGUA[T(cur).t]) return;
      const j = detras(de, cur);
      if (j == null) return;
      if (T(j).t === TERRAPLEN) { frena.add(j); return; }
      pasa.push([cur, j]); flooded.add(j);
      de = cur; cur = j;
    }
  };
  for (const s of srcList) {
    const x = T(s);
    // (jefe «mar de fondo»: las escolleras pueden ceder)
    if (x.dique && isRiver && m.diqueCede && RI() < m.diqueCede) { x.dique = false; x.cheap = false; rotos.push(s); }
    if (x.dique && !isRiver && m.escolleraCede && RI() < m.escolleraCede) { x.dique = false; x.cheap = false; rotos.push(s); }
    if (x.dique && x.cheap && !tiene('granPresa') && RI() < DIQUE_BARATO_CEDE) { x.dique = false; x.cheap = false; failed.push(s); }
    if (x.dique) { if (isRiver) carry += p0 * arrastre; held.push(s); arriba = isRiver && tiene('escalonado'); continue; }
    // T-19: el dique escalonado frena también el tramo de río siguiente
    if (arriba) { arriba = false; held.push(s); continue; }
    const pt = Math.min(0.9, p0 + carry); if (isRiver) carry *= 0.5;
    nb4(s).forEach(n => {
      const tt = T(n).t;
      if (tt === 'R' || tt === 'M') return;
      if (tt === TERRAPLEN) { frena.add(n); if (isRiver) carry += p0 * TERRAPLEN_ARRASTRE; return; }
      if (RI() < pt) llega(s, n);
    });
  }
  if (failed.length) ev.push({text:failed.length === 1 ? t('log.diqueCede1') : t('log.diqueCedeN', {n: failed.length}), kind:'bad', tiles:failed.map(i => [i,'dmg'])});
  // v15: los que rompe el jefe no son «baratos»: tienen su propio texto
  if (rotos.length) {
    const n = rotos.length;
    const text = isRiver ? (n === 1 ? t('log.diqueRoto1') : t('log.diqueRotoN', {n})) : (n === 1 ? t('log.escolleraRota1') : t('log.escolleraRotaN', {n}));
    ev.push({text, kind:'bad', tiles:rotos.map(i => [i,'dmg'])});
  }
  if (held.length) {
    save(isRiver ? 'dique' : 'escollera', held.length);
    // (v17: con las obras escalonadas el dique no empuja el agua, así que no se dice)
    const uno = held.length === 1;
    const text = !isRiver ? t(uno ? 'log.escollera1' : 'log.escolleraN', {n: held.length})
      : arrastre ? t(uno ? 'log.dique1' : 'log.diqueN', {n: held.length}) : t(uno ? 'log.diqueQuieto1' : 'log.diqueQuietoN', {n: held.length});
    ev.push({text, kind:'good', tiles:held.map(i => [i,'ok'])});
  }
  if (frena.size) { save('terraplen', frena.size); ev.push({text:t('log.terraplenFrena'), kind:'good', tiles:[...frena].map(i => [i,'ok'])}); }
  if (flooded.size) ev.push({text:t(isRiver ? 'log.inundaRio' : 'log.inundaMar', {n: flooded.size, s: pl(flooded.size)}), kind:'warn', tiles:[...flooded].map(i => [i,'flood'])});
  else ev.push({text:t(isRiver ? 'log.noInundaRio' : 'log.noInundaMar'), kind:'good'});
  tapados.forEach(i => { save('sacos'); ev.push({text:t('log.sacosAgujero', {lugar: tileName(i)}), kind:'good', tiles:[[i,'ok']]}); });
  pasa.forEach(([a, b]) => { const d = tileName(b), al = d.startsWith('el '); ev.push({text:t(al ? 'log.aguaPasaAl' : 'log.aguaPasa', {lugar: tileName(a), destino: al ? d.slice(3) : d}), kind:'warn', tiles:[[a,'flood'],[b,'flood']]}); });
  [...flooded].filter(i => BUILD.has(T(i).t)).forEach(i => damage(i, cause, ctx).forEach(e => ev.push(e)));
}

const idxDe = (tipo) => G.tiles.map((x, i) => x.t === tipo ? i : -1).filter(i => i >= 0);

// Cómo se propaga el fuego. Lo usan el incendio de verdad y el mapa de riesgo (js/riesgo.js), así los dos
// siguen siempre las mismas reglas (v17). Ruinas, solar y terraplén arden como un prado, sin dañarse.
const ARDE = {B:.7, P:.3, L:.15, C:.45, A:.45, G:.45, O:.45, W:.2, H:.45, U:.3, V:.3, E:.3};
const FUEGO_TOPE = 26;
export const LADERA_POR_BOSQUE = 3;   // lo que se desgasta la ladera por cada bosque quemado
// Dónde empieza el incendio. mezclar: baraja una lista de casillas.
// v18: cada foco prende en un bosque; si no hay bastantes, la mitad de los que faltan prende en prados (antes, sin
// ningún bosque prendían todos en los prados, junto a las casas, y con dos bosques sólo había dos focos: por eso
// Repoblación valía más que las maestras).
export const nFocos = (I) => focosIncendio(I, peligro()) + (jefeMod().focos || 0);
export function elegirFocos(I, mezclar) {
  const n = nFocos(I), b = mezclar(idxDe('B')).slice(0, n);
  return b.concat(mezclar(idxDe('P')).slice(0, Math.floor((n - b.length) * FOCOS_PRADO)));
}
export const modFuego = (seco) => (jefeMod().fuego || 0) + (seco ? 0.15 : 0) - (G.perks.bomberos ? 0.2 : 0) - (healthy('bombero') ? 0.12 : 0);
// Probabilidad de que el fuego pase a cada casilla desde una vecina que arde (-1: un claro, que lo corta).
export const mapaArder = (mod) => G.tiles.map(x => { if (x.t === 'X') return -1; const p = x.t === 'G' && x.reforzada ? 0.2 : (ARDE[x.t] || 0); return p + (p > 0 ? mod : 0); });
const VECINAS = Array.from({length: N}, (_, i) => nb4(i));
// arder: lo que da mapaArder. azar(c, k): la tirada para que el fuego pase de la casilla c a su vecina número k.
export function propagarFuego(starts, arder, azar) {
  const burned = new Set(starts), blocked = new Set(), q = starts.slice(), tope = FUEGO_TOPE + (jefeMod().fuegoTope || 0);
  while (q.length && burned.size < tope) {
    const c = q.shift(), vs = VECINAS[c];
    for (let k = 0; k < vs.length; k++) {
      const n = vs[k];
      if (burned.has(n)) continue;
      if (arder[n] < 0) { blocked.add(n); continue; }
      if (azar(c, k) < arder[n]) { burned.add(n); q.push(n); }
    }
  }
  return {burned, blocked};
}

// Una función por desastre. I = intensidad (1-3); ev = lista de sucesos; ctx = {dmg, dry}.
export const RESOLVE = {
  riada(I, ev, ctx) {
    ev.push({text:t('log.riada'), kind:'title', tiles:town().river.map(i => [i,'flood'])});
    waterFlood(town().river, riadaP(I, town().riadaMult, false, peligro()) * presa(), 'agua', ev, ctx, true);
  },
  temporal(I, ev, ctx) {
    const sea = idxDe('M');
    ev.push({text:t('log.temporal'), kind:'title', tiles:sea.map(i => [i,'flood'])});
    waterFlood(sea, temporalP(I, false, peligro()) * presa(), 'mar', ev, ctx, false);
  },
  incendio(I, ev, ctx) {
    const starts = elegirFocos(I, (l) => shuffle(l, RI));
    const {burned, blocked} = propagarFuego(starts, mapaArder(modFuego(ctx.dry)), () => RI());
    ev.push({text:t(ctx.dry ? 'log.incendioSeco' : 'log.incendio'), kind:'title', tiles:starts.map(i => [i,'fire'])});
    if (healthy('bombero')) { const b = G.workers.find(w => w.of === 'bombero' && !w.gone && !w.inj); ev.push({text:t('log.bombero', {nombre: b.name, oficio: ofName(b)}), kind:'good'}); }
    ev.push({text:t('log.llamas', {n: burned.size}), kind:'warn', tiles:[...burned].map(i => [i,'fire'])});
    if (blocked.size) { save('cortafuegos'); ev.push({text:t('log.cortafuegos'), kind:'good', tiles:[...blocked].map(i => [i,'ok'])}); }
    let trees = 0;
    [...burned].forEach(i => { if (T(i).t === 'B') { T(i).t = 'Q'; trees++; } });
    [...burned].filter(i => BUILD.has(T(i).t)).forEach(i => damage(i, 'fuego', ctx).forEach(e => ev.push(e)));
    if (trees) {
      const add = LADERA_POR_BOSQUE * trees; G.res.riesgo = clamp(G.res.riesgo + add, 0, topeLadera());
      ev.push({text:t('log.sinArboles', {n: add}), kind:'cascade'});
    }
  },
  tormenta(I, ev, ctx) {
    ev.push({text:t('log.tormenta'), kind:'title'});
    // T-19: los blancos se sortean antes (blancosTormenta), para que el mapa fino pueda enseñarlos
    blancosTormenta(I).forEach(i => {
      // T-21: el pararrayos se gasta. Para el rayo el que más aguante le quede; al llegar a
      // PARARRAYOS_AGUANTA se quema y hay que poner otro.
      const cubren = G.tiles.map((x, j) => x.rayo && cheb(i, j) <= 1 ? j : -1).filter(j => j >= 0);
      if (cubren.length) {
        const pj = cubren.sort((a, b) => (T(a).cargas || 0) - (T(b).cargas || 0) || a - b)[0], px = T(pj);
        save('pararrayos'); ev.push({text:t('log.pararrayos', {lugar: tileName(i)}), kind:'good', tiles:[[i,'ok']]});
        px.cargas = (px.cargas || 0) + 1;
        if (px.cargas >= aguantePararrayos()) { px.rayo = false; px.cargas = 0; ev.push({text:t('log.pararrayosRoto', {lugar: tileName(pj), n: aguantePararrayos()}), kind:'bad', tiles:[[pj,'bolt']]}); }
        return;
      }
      ev.push({text:t('log.rayo', {lugar: tileName(i)}), kind:'warn', tiles:[[i,'bolt']]});
      damage(i, 'rayo', ctx).forEach(e => ev.push(e));
    });
  },
  alud(I, ev, ctx) {
    ev.push({text:t('log.alud'), kind:'title', tiles:G.NIEVE.map(i => [i,'snow'])});
    const pTrig = probAlud(I);
    // (jefe «el gran alud»: cada muro puede no frenarlo)
    const frena = (x) => x.muro && !(jefeMod().muroCede && RI() < jefeMod().muroCede);
    const cols = {};
    G.NIEVE.forEach(i => { const c = i % 7; if (cols[c] === undefined || i < cols[c]) cols[c] = i; });
    let any = false;
    Object.values(cols).forEach(s => {
      if (RI() >= pTrig) return;
      any = true;
      if (frena(T(s))) { save('muro'); ev.push({text:t('log.muroNevero'), kind:'good', tiles:[[s,'ok']]}); return; }
      const path = [s]; let alcanzados = 0;
      for (let j = s + 7; j < 56; j += 7) {
        const x = T(j);
        if (x.t === 'S') { path.push(j); if (frena(x)) { save('muro'); ev.push({text:t('log.muroMedio'), kind:'good', tiles:path.map(p => [p,'snow']).concat([[j,'ok']])}); return; } continue; }
        if (frena(x)) { save('muro'); ev.push({text:t('log.muroLadera'), kind:'good', tiles:path.map(p => [p,'snow']).concat([[j,'ok']])}); return; }
        if (x.t === 'B' && !(jefeMod().muroCede && RI() < jefeMod().muroCede)) { save('bosque'); ev.push({text:t('log.aludBosque'), kind:'good', tiles:path.map(p => [p,'snow']).concat([[j,'ok']])}); return; }
        if (BUILD.has(x.t)) { ev.push({text:t('log.aludLlega', {lugar: tileName(j)}), kind:'warn', tiles:path.map(p => [p,'snow']).concat([[j,'snow']])}); damage(j, 'nieve', ctx).forEach(e => ev.push(e));
          // v19: a veces no se para en el primer edificio y llega al siguiente
          if (!alcanzados++ && jefeMod().alcanzaDos && RI() < jefeMod().alcanzaDos) { path.push(j); continue; }
          return; }
        path.push(j);
      }
      if (!alcanzados) ev.push({text:t('log.aludValle'), kind:'info', tiles:path.map(p => [p,'snow'])});
    });
    if (!any) ev.push({text:t('log.aludAguanta'), kind:'good'});
  },
  sequia(I, ev, ctx) {
    ev.push({text:t('log.sequia'), kind:'title'});
    let need = 3 * I; const al = aljibeOk(), ref = granjasReforzadasOk();
    if (al) { need = Math.ceil(need / 2); save('aljibe'); ev.push({text:t('log.aljibe'), kind:'good', tiles:[[G.tiles.findIndex(x => x.t === 'W'),'ok']]}); }
    if (ref) { need = Math.max(0, need - ref * GRANJA_REFORZADA_SEQUIA); save('granjaReforzada', ref); ev.push({text:t('log.granjaReforzadaSequia'), kind:'good', tiles:G.tiles.map((x, i) => x.t === 'G' && !x.dmg && x.reforzada ? [i,'ok'] : null).filter(Boolean)}); }
    const lost = Math.min(need, G.res.comida); G.res.comida -= lost;
    ev.push({text:t('log.comidaPerdida', {n: lost}), kind:'warn'});
    if (lost < need) { G.res.moral = clamp(G.res.moral - 8, 0, 100); G.stats.cause.hambre = (G.stats.cause.hambre || 0) + 1; ev.push({text:t('log.sinReservas'), kind:'bad'}); }
    G.res.moral = clamp(G.res.moral - MORAL_SEQUIA, 0, 100);
    // v18: con el aljibe se riega y la tierra no se queda seca
    if (!al) { ctx.dry = true; G.dry = true; }
    if (!al && !ref) { G.dryFarm = true; ev.push({text:t('log.camposSecos'), kind:'cascade'}); }
    ev.push(al ? {text:t('log.aljibeRiega'), kind:'good'} : {text:t('log.tierraSeca'), kind:'cascade'});
  },
  ola(I, ev, ctx) {
    ev.push({text:t('log.ola'), kind:'title'});
    const luz = !aytoDown();
    let her = (luz ? OLA_HERIDOS : OLA_HERIDOS + 1) * I - medicas();
    her = Math.max(0, her);
    if (luz) { save('refugio'); ev.push({text:t('log.refugio'), kind:'good', tiles:[[aytoIdx(),'ok']]}); }
    else ev.push({text:t('log.sinRefugio'), kind:'cascade', tiles:[[aytoIdx(),'dmg']]});
    G.res.heridos += her; G.res.moral = clamp(G.res.moral - MORAL_OLA, 0, 100);
    if (her) { G.stats.cause.calor = (G.stats.cause.calor || 0) + 1; ev.push({text:t('log.golpesCalor', {n: her, s: pl(her)}), kind:'bad'}); }
    if (I >= 2 && !luz) {
      const av = G.workers.filter(w => !w.gone && !w.inj && !w.temp);
      if (av.length) { const w = pick(av, RI); w.inj = 1; ev.push({text:t('log.golpeVecino', {nombre: w.name, oficio: ofName(w)}), kind:'bad'}); }
    }
    ctx.dry = true; G.dry = true;
    ev.push({text:t('log.todoSeco'), kind:'cascade'});
  },
  plaga(I, ev, ctx) {
    ev.push({text:t('log.plaga'), kind:'title', tiles:G.tiles.map((x, i) => x.t === 'G' ? [i,'bolt'] : null).filter(Boolean)});
    let frac = (0.2 + 0.1 * I) * (jefeMod().plaga || 1); const half = G.lastAgri || G.alc === 'agricultor', ref = granjasReforzadasOk();
    // (jefe «plaga del siglo»: la plaga daña todas las granjas)
    if (jefeMod().granjas) G.tiles.forEach((x, i) => { if (x.t === 'G' && !x.dmg) damage(i, 'plaga', ctx).forEach(e => ev.push(e)); });
    if (half) { frac /= 2; ev.push({text:t(G.lastAgri ? 'log.plagaAgricultor' : 'log.plagaAlcalde'), kind:'good'}); }
    if (ref) { frac *= Math.pow(GRANJA_REFORZADA_PLAGA, ref); save('granjaReforzada', ref); ev.push({text:t('log.granjaReforzadaPlaga'), kind:'good', tiles:G.tiles.map((x, i) => x.t === 'G' && !x.dmg && x.reforzada ? [i,'ok'] : null).filter(Boolean)}); }
    const lost = Math.round(G.res.comida * frac);
    G.res.comida -= lost; G.res.moral = clamp(G.res.moral - MORAL_PLAGA, 0, 100);
    ev.push({text:t('log.plagaPierde', {n: lost}), kind:lost > 0 ? 'warn' : 'good'});
  }
};

// Probabilidad (0-1) de que la ladera se deslice con estos desastres y este desgaste. La usan el impacto y todo
// lo que enseña la pantalla (v17: antes se enseñaba el desgaste como si fuera la probabilidad).
export const probLadera = (types, I, desgaste = G.res.riesgo) =>
  clamp(deslizamientoP(desgaste, Math.max(...types.map(k => SLIDE_MULT[k])), Math.max(...types.map(k => intensidadDe(k, I))), peligro()), 0, 1);

export const probAlud = (I) => jefeMod().aludTodas ? 1 : Math.min(0.95, aludP(I, G.res.riesgo, peligro()) * (jefeMod().alud || 1));

// Resuelve el desastre previsto: lo calcula todo de golpe y deja los sucesos en G.impact
// para que la vista los vaya contando. G.phase pasa a 'impact'.
export function startImpact() {
  G.snap = JSON.parse(JSON.stringify(G.res));
  G.snapTiles = G.tiles.map(x => ({t:x.t, dmg:x.dmg, fam:familias(x), contra:golpesContra(x), reforzada:!!x.reforzada}));
  const inicio = fotoInicio();
  G.hombro = null;   // v16, «arrimar el hombro»: la casa salvada en este desastre
  G.res.heridos = 0;
  // DB-10 (decidido con Iñigo el 21-12): la herida dura también el desastre. Quien llega herido no
  // protege (bombero, médica) y, si vuelve a herirse, se marcha; se cura al acabar el impacto.
  const heridosAntes = G.workers.filter(w => w.inj && !w.gone);
  G.dryFarm = false;
  const ev = [], ctx = {dmg:0, dry:G.dry, vecinos: vecinosCasaDanada(avisados())}, I = G.fc.I, types = G.fc.real;
  const pagos = []; cobrarRefugio(pagos);   // las familias del refugio pagan su estancia (o vuelven a casa)
  G.dry = false;
  // T-19: la brigada de rescate de la enfermera: ya se sabe qué llega; llena las plazas libres del
  // refugio con las casas en más peligro, sin coste de entrada.
  // (con la evacuación total, maestra, entran todas las casas en peligro aunque no haya plazas)
  // (T-19: es la maestra de «Nadie se queda fuera»: entran todas las casas en peligro, aunque no haya plazas)
  const total = tiene('evacuacionTotal');
  if (G.alc === 'enfermera' && total) {
    const r = riskFor(types, I), metidas = [];
    G.tiles.map((x, i) => x.t === 'C' && !x.evac && familias(x) > 0 && r[i] >= 0.1 ? i : -1).filter(i => i >= 0)
      .sort((a, b) => r[b] * familias(T(b)) - r[a] * familias(T(a)) || a - b)
      .forEach(i => { if (total || plazasLibres() >= familias(T(i))) { evacuarCasa(i); metidas.push(i); } });
    if (metidas.length) pagos.push({text:t('log.brigada', {n: metidas.length}), kind:'good', tiles:metidas.map(i => [i,'ok'])});
  }
  const j = jefe();
  if (j && G.idx === G.schedule.length - 1) ev.push({text:t('log.jefe', {nombre: t('jefes.' + j.id + '.nombre')}), kind:'title'});
  types.forEach(k => RESOLVE[k](intensidadDe(k, I), ev, ctx));
  if (avisados()) ev.splice(1, 0, {text:t('log.avisados'), kind:'good'});
  if (pagos.length) ev.splice(1, 0, ...pagos);
  const slide = G.SLIDE.filter(i => BUILD.has(T(i).t)); // ruinas y solares no se dañan
  if (slide.length && !presaSujeta()) {
    const mult = Math.max(...types.map(k => SLIDE_MULT[k])), chance = probLadera(types, I);
    if (mult > 0 && RI() < chance) {
      ev.push({text:t('log.deslizamiento'), kind:'cascade', tiles:G.LADERA.map(i => [i,'slide'])});
      shuffle(slide, RI).slice(0, deslizamientoCasillas(I)).forEach(i => damage(i, 'tierra', ctx).forEach(e => ev.push(e)));
    } else if (mult > 0 && G.res.riesgo >= 30) {
      ev.push({text:t('log.laderaCruje'), kind:'info', tiles:G.LADERA.map(i => [i,'ok'])});
    }
  }
  // T-19, refugio comunal (maestra del agricultor): las casas evacuadas dañadas se reparan solas
  if (tiene('refugioComunal')) G.tiles.forEach((x, i) => { if (x.t === 'C' && x.evac && x.dmg) { x.dmg = false; ev.push({text:t('log.refugioComunal', {lugar: nombreCasa(i)}), kind:'good', tiles:[[i,'ok']]}); } });
  finDeImpacto(inicio, ev);
  const perdidos = G.snap.pop - G.res.pop;   // v16: los que se han ido en este desastre (para el trato)
  const need = Math.ceil(G.res.pop / 6), refG = granjasReforzadasOk();
  if (G.res.comida >= need) {
    G.res.comida -= need;
    const sube = 1 + refG * GRANJA_REFORZADA_MORAL * (tiene('granjasModelo') ? MODELO_FACTOR : 1);
    G.res.moral = clamp(G.res.moral + sube, 0, 100);
    ev.push({text:t('log.consume', {n: need, moral: sube}), kind:'info'});
  }
  else { G.res.comida = 0; G.res.moral = clamp(G.res.moral - 15, 0, 100); G.stats.cause.hambre = (G.stats.cause.hambre || 0) + 1; ev.push({text:t('log.hambre'), kind:'bad'}); }
  // v18: sólo hay alivio si lo que ha venido podía dañar edificios (antes, una sequía subía la moral)
  if (ctx.dmg === 0 && types.some(k => DANAN.includes(k))) { G.res.moral = clamp(G.res.moral + 5, 0, 100); ev.push({text:t('log.alivio'), kind:'good'}); }
  trasElDesastre(ev);
  evaluarTrato(ctx.golpeadas || new Set(), perdidos, ev);
  const nDes = desanimados(G.res.moral);
  if (nDes) ev.push({text:t(nDes === 1 ? 'log.desanimo1' : 'log.desanimoN', {n: nDes, moral: G.res.moral}), kind:'cascade'});
  // DB-07: el dique barato sigue siendo barato (puede ceder en cualquier riada); sólo se acaba la oferta.
  G.cheapDique = false;
  heridosAntes.forEach(w => { if (!w.gone) w.inj = 0; });
  G.workers = G.workers.filter(w => !w.temp);
  for (const k in G.alloc) G.alloc[k] = G.alloc[k].filter(id => G.workers.some(w => w.id === id));
  G.lastDmg = ctx.golpeadas ? ctx.golpeadas.size : 0;   // v17: edificios dañados, no golpes
  G.insp = null; G.heat = false;
  G.impact = {events:ev, shown:1};
  G.phase = 'impact'; G.msg = '';
}

// T-19: lo que hacen algunas mejoras al acabar cada desastre, después de comer.
function trasElDesastre(ev) {
  const r = G.res;
  if (r.heridos > 0) {
    const pagan = Math.min(r.heridos, Math.floor(r.dinero / HERIDO_DINERO)), sin = r.heridos - pagan;
    if (pagan) { r.dinero -= pagan * HERIDO_DINERO; ev.push({text:t('log.curar', {n: pagan, s: pl(pagan), dinero: pagan * HERIDO_DINERO}), kind:'info'}); }
    if (sin) { r.moral = clamp(r.moral - sin * HERIDO_MORAL, 0, 100); ev.push({text:t('log.sinCurar', {n: sin, s: pl(sin), moral: sin * HERIDO_MORAL}), kind:'bad'}); }
  }
  if (tiene('silos')) { const d = Math.min(SILOS_TOPE, Math.floor(r.comida / SILOS_CADA)); if (d) { r.dinero += d; ev.push({text:t('log.silos', {n: d}), kind:'good'}); } }
  if (tiene('cocina') && r.comida >= COCINA_COMIDA) { r.moral = clamp(r.moral + COCINA_MORAL, 0, 100); ev.push({text:t('log.cocina', {n: COCINA_MORAL}), kind:'good'}); }
  // v16, trueque: la comida que queda atrae madera
  if (tiene('trueque') && r.comida >= TRUEQUE_COMIDA) { const m = Math.floor(r.comida / TRUEQUE_COMIDA); r.madera += m; ev.push({text:t('log.trueque', {n: m}), kind:'good'}); }
  // premios por pieza
  const diques = G.tiles.filter(x => x.dique).length;
  const obras = diques + G.tiles.filter(x => x.muro).length;
  if (tiene('mantenimiento') && obras) {
    const d = MANTENIMIENTO_DINERO * obras, l = Math.min(r.riesgo, MANTENIMIENTO_LADERA * obras);
    r.dinero += d; r.riesgo -= l; ev.push({text:t('log.mantenimiento', {n: d, ladera: l}), kind:'good'});
  }
  const ref = granjasReforzadasOk();
  if (tiene('feria') && ref) { r.moral = clamp(r.moral + FERIA_MORAL * ref, 0, 100); r.dinero += FERIA_DINERO * ref; ev.push({text:t('log.feria', {moral: FERIA_MORAL * ref, dinero: FERIA_DINERO * ref}), kind:'good'}); }
  const dentro = G.tiles.reduce((s, x) => s + (x.evac ? familias(x) : 0), 0);
  if (tiene('huerta') && dentro) { const m = HUERTA_MORAL * dentro; r.moral = clamp(r.moral + m, 0, 100); ev.push({text:t('log.huerta', {n: m}), kind:'good'}); }
  if (tiene('agradecidos') && dentro) { const m = AGRADECIDOS_MORAL * dentro, c = AGRADECIDOS_COMIDA * dentro; r.moral = clamp(r.moral + m, 0, 100); r.comida += c; ev.push({text:t('log.agradecidos', {n: m, comida: c}), kind:'good'}); }
  // cuidados en casa (enfermera): las casas dañadas en este desastre recuperan 1 vecino, hasta 2 por médica
  // del pueblo (aunque esté herida: atiende igual)
  if (tiene('cuidados')) {
    const nuevas = G.tiles.filter((x, i) => x.t === 'C' && x.dmg && !x.evac && familias(x) > 0 && G.snapTiles[i] && !G.snapTiles[i].dmg).length;
    const v = Math.min(nuevas, CUIDADOS_CASAS * G.workers.filter(w => w.of === 'medico' && !w.gone).length);
    if (v) { r.pop += v; ev.push({text:t('log.cuidados', {n: v}), kind:'good'}); }
  }
  if (tiene('mecenazgo') && r.dinero >= MECENAZGO_CADA) { const m = Math.min(MECENAZGO_TOPE, MECENAZGO_MORAL * Math.floor(r.dinero / MECENAZGO_CADA)); r.moral = clamp(r.moral + m, 0, 100); ev.push({text:t('log.mecenazgo', {n: m}), kind:'good'}); }
  if (tiene('abundancia') && ref) { const v = ref * ABUNDANCIA_VECINOS; r.pop += v; ev.push({text:t('log.abundancia', {n: v}), kind:'good'}); }
  // la evacuación total puede dejar el refugio por encima de sus plazas: las que no caben vuelven a casa
  if (tiene('evacuacionTotal')) vaciarRefugio(ev);
  if (tiene('prestamo')) {
    if (r.dinero >= PRESTAMO_CUOTA) { r.dinero -= PRESTAMO_CUOTA; ev.push({text:t('log.prestamo', {n: PRESTAMO_CUOTA}), kind:'info'}); }
    else { r.moral = clamp(r.moral - PRESTAMO_IMPAGO_MORAL, 0, 100); ev.push({text:t('log.prestamoImpago', {n: PRESTAMO_IMPAGO_MORAL}), kind:'bad'}); }
  }
}
