// Crear una partida y preparar la previsión de cada desastre. Sin pantalla.
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';
import { PAIRS } from '../data/desastres.js';
import { OFICIOS_INICIALES } from '../data/gente.js';
import { TEMPORADA, VECINOS_INICIO, SEMILLA_RETO, PREVISION, MEMORIA_BONUS, ENFRIAMIENTO_DESASTRE, desanimados, COMBO_DESDE, COMBO_P, COMBO_P_ULTIMO,
  INGENIERA_PIEDRA_INI, AGRICULTOR_COMIDA_INI, TESORERO_DINERO_INI, TESORERO_MORAL_INI, ALERTA_COMIDA, BLINDAJE_CASAS, PAZ_SOCIAL_MORAL } from '../data/balance.js';
import { familias } from './casas.js';
import { RS, RI, rnd, pick, shuffle, wpick, mulberry32, hashStr, azarLibre, azarConSemilla } from './azar.js';
import { G, setG, town, aytoDown, obsLevel, obsOk, intensity, newWorker, computeGeo, cleanAlloc, freeWorkers, tiene, tratoActivo } from './estado.js';
import { JEFES } from '../data/jefes.js';
import { CAMPANA_MATERIALES } from '../data/tratos.js';
import { planTratos } from './tratos.js';
import { presentarVecinos } from './vecinos.js';

// Desastres que ya han golpeado al pueblo esta temporada (memoria del pueblo, T-17).
export function desastresVistos() {
  const s = new Set();
  if (G && G.stats && Array.isArray(G.stats.hist)) G.stats.hist.forEach(h => (h.types || []).forEach(k => s.add(k)));
  return s;
}
const VUELCOS = 6;   // tiradas para los cambios de favorito de una preparación (una por turno, y sobran)
export function tieneMemoria(types) {
  const vistos = desastresVistos();
  return Array.isArray(types) && types.some(k => vistos.has(k));
}

// Pueblo y alcalde del reto de una fecha (sin tocar el azar de la partida en curso).
export function retoDelDia(fecha) {
  const f = mulberry32(hashStr(SEMILLA_RETO + fecha));
  return {town: pick(Object.keys(TOWNS), f), alc: pick(ALCALDES, f).id};
}

// opts: {town, alc} para una temporada normal, o {daily: 'AAAA-MM-DD'} para el reto diario.
// Con {semilla} la temporada normal es reproducible (simulaciones y tests); sin ella, al azar.
export function newGame(opts) {
  const daily = opts.daily;
  if (daily) azarConSemilla(SEMILLA_RETO + daily);
  else if (opts.semilla != null) azarConSemilla('sim-' + opts.semilla);
  else azarLibre();
  const townKey = daily ? pick(Object.keys(TOWNS)) : opts.town;
  const alc = daily ? pick(ALCALDES).id : opts.alc;
  const moralIni = alc === 'tesorero' ? TESORERO_MORAL_INI : 70;
  setG({
    daily: daily || null, town: townKey, alc,
    phase:'forecast', idx:0, turn:1, maxTurns:3,
    tiles: TOWNS[townKey].map.join('').split('').map(x => ({t:x, dmg:false, dique:false, cheap:false, sacos:false, rayo:false, cargas:0, muro:false, evac:false, contra:false, reforzada:false, ...(x === 'C' ? {propia:true, huespedes:[]} : {})})),
    res:{pop:VECINOS_INICIO, heridos:0, moral:moralIni, dinero:60, madera:4, piedra:3, comida:12, riesgo:10},
    workers:[], nextId:1,
    alloc:{talar:[], cantera:[], granja:[], recaudar:[]}, busy:[], sel:null, msg:'', insp:null, heat:false,
    perks:{voluntarios:0, radar:0, bomba:false, bomberos:false, carpinteros:false, muros:false},
    chosen:[], fc:null, impact:null, result:null, lost:null, event:null, eventCtx:null,
    dry:false, dryFarm:false, cheapDique:false, lostTurn:0, paperwork:false, desanimados:[], lastAgri:false, sondeoHecho:false,
    stats:{cause:{}, saves:{}, builds:{}, hist:[], startPop:VECINOS_INICIO, startMoral:moralIni}, lastEvent:null
  });
  computeGeo();
  if (alc === 'ingeniera') G.res.piedra += INGENIERA_PIEDRA_INI;
  if (alc === 'agricultor') G.res.comida += AGRICULTOR_COMIDA_INI;
  if (alc === 'tesorero') G.res.dinero += TESORERO_DINERO_INI;
  OFICIOS_INICIALES.forEach(of => newWorker(of));
  // Calendario de desastres (igual para todos en el reto diario):
  // pesos del pueblo con enfriamiento (T-17) y nunca el mismo desastre dos veces seguidas.
  const pool = TOWNS[townKey].pool, pairs = PAIRS.filter(p => pool[p[0]] && pool[p[1]]);
  const veces = {};
  G.schedule = [];
  // Sortea lo que puede llegar en el puesto i, según lo que ya ha pasado.
  const sortear = (i) => {
    const comboP = i >= COMBO_DESDE ? (i === TEMPORADA - 1 ? COMBO_P_ULTIMO : COMBO_P) : 0;
    const prev = i >= 1 ? G.schedule[i - 1].types : [];
    if (pairs.length && RS() < comboP) {
      const prevKey = prev.length === 2 ? prev.slice().sort().join('+') : '';
      let candPairs = pairs.length > 1 && prevKey ? pairs.filter(p => p.slice().sort().join('+') !== prevKey) : pairs;
      if (!candPairs.length) candPairs = pairs;
      // T-21: la pareja sale según los pesos del pueblo (con su enfriamiento), no al azar uniforme; y
      // el último desastre nunca es plaga + sequía, que no daña ningún edificio.
      const final = i === TEMPORADA - 1, peso = {};
      candPairs.forEach(p => {
        if (final && p.includes('plaga') && p.includes('sequia')) return;
        peso[p.join('+')] = pool[p[0]] * pool[p[1]] * Math.pow(ENFRIAMIENTO_DESASTRE, (veces[p[0]] || 0) + (veces[p[1]] || 0));
      });
      return (Object.keys(peso).length ? wpick(peso) : pick(candPairs).join('+')).split('+');
    }
    const poolEff = {};
    for (const k in pool) {
      if (prev.includes(k) && Object.keys(pool).length > prev.length) continue;
      poolEff[k] = pool[k] * Math.pow(ENFRIAMIENTO_DESASTRE, veces[k] || 0);
    }
    return [wpick(Object.keys(poolEff).length ? poolEff : pool)];
  };
  // v18: el desastre real y el señuelo salen del mismo sorteo, los dos a la vez, y si coinciden se repiten los
  // dos. Así son intercambiables: nada de lo que se ve en las dos opciones delata cuál es la real (antes el
  // señuelo podía repetir el desastre anterior, que nunca se repite, o salir sin enfriamiento).
  const clave = (p) => p.slice().sort().join('+');
  for (let i = 0; i < TEMPORADA; i++) {
    let types, decoy, guard = 0;
    do { types = sortear(i); decoy = sortear(i); } while (clave(types) === clave(decoy) && guard++ < 60);
    types.forEach(k => { veces[k] = (veces[k] || 0) + 1; });
    G.schedule.push({types, decoy, I:intensity(i)});
  }
  // Los números de la previsión, el fallo, los vuelcos y las variantes de texto se sortean al empezar:
  // así lo que construya el jugador nunca cambia el azar del reto diario (T-12 §B.6, T-17).
  G.schedule.forEach(s => {
    s.u = [RS(), RS(), RS()];
    s.uFallo = RS();
    s.uVuelco = Array.from({length: VUELCOS}, () => RS());
    s.uTexto = [RS(), RS()];
  });
  // T-19 fase 2: el jefe del pueblo es el último desastre, sorteado entre dos y visible desde el turno 1.
  const jefes = JEFES[townKey] || [];
  if (jefes.length) {
    const j = pick(jefes); G.jefe = j.id;
    const ult = G.schedule[TEMPORADA - 1]; ult.types = j.types.slice(); ult.decoy = j.types.slice(); ult.jefe = j.id;
  }
  presentarVecinos();   // v20: quiénes de ellos tienen historia propia este año
  planTratos();   // v16: qué tratos habrá esta temporada (con su propio azar)
  newForecast();
}

// La confianza del parte (pFav) y la probabilidad mostrada al desastre real (pReal) en el turno actual.
// Previsión honesta (T-17): en el primer turno el parte acierta cuando uFallo < pFav/100; si falla, apunta al
// señuelo y al llegar el impacto cae la opción minoritaria. Sondeo fuerza acierto al 100 %.
// v18: al subir la confianza de c1 a c2, el parte puede cambiar de favorito en los dos sentidos, con la
// probabilidad justa para que el favorito de cada turno acierte c2, haya cambiado o no (antes sólo cambiaba para
// acertar, y un cambio delataba el desastre). Se mantiene con probabilidad p = (c1 + c2 − 1) / (2·c2 − 1).
export function afinarPrevision() {
  // (T-19: con la alerta temprana hay 4 turnos; el primero cuenta como el primer tramo)
  const f = G.fc, tr = Math.max(1, Math.min(3, G.turn + (3 - G.maxTurns))), lvl = obsLevel();
  const [lo, hi] = PREVISION[lvl][tr - 1];
  const base = Math.round(lo + f.u[tr - 1] * (hi - lo));
  const mem = tieneMemoria(f.real) || tieneMemoria(f.decoy);   // v18: cuenta cualquiera de las dos, para no delatar
  const conf = Math.min(98, base + (mem ? MEMORIA_BONUS : 0));
  // (el jefe está anunciado desde el principio: el parte del último desastre acierta siempre)
  const anunciado = !!G.jefe && G.idx === TEMPORADA - 1;
  const antes = f.pFav, primero = !f.hist.length, iba = f.acierta;
  f.pFav = G.sondeoHecho || anunciado ? 100 : Math.max(f.pFav || 50, conf);
  if (f.pFav >= 100) f.acierta = true;
  else if (primero) f.acierta = f.uFallo < f.pFav / 100;
  else if (f.pFav > antes) {
    const c1 = antes / 100, c2 = f.pFav / 100, p = (c1 + c2 - 1) / (2 * c2 - 1);
    const sigue = (f.uVuelco || [])[f.hist.length - 1] < (f.acierta ? p * c2 / c1 : p * (1 - c2) / (1 - c1));
    if (!sigue) f.acierta = !f.acierta;
  }
  f.vuelco = !primero && iba !== f.acierta;   // el favorito ha cambiado en este turno
  f.pReal = f.acierta ? f.pFav : (100 - f.pFav);
  f.lvl = lvl; f.tramo = tr;
  f.fuentes = {obs: obsOk(), radar: G.perks.radar > 0, alc: G.alc === 'meteorologa'};
  f.hist.push(f.pReal);
  if (!f.histFav) f.histFav = [];
  f.histFav.push(f.pFav);
}

// La previsión del próximo desastre: el real y un señuelo, con la probabilidad que da el observatorio.
export function newForecast() {
  G.maxTurns = Math.max(1, (aytoDown() ? 2 : 3) - G.lostTurn + (tiene('largoPlazo') ? 1 : 0)
    + (tiene('campana') && G.idx === TEMPORADA - 1 ? 1 : 0)              // v16: la campana vieja, antes del jefe
    - ((tratoActivo() || {}).id === 'puesto' ? 1 : 0));                  // v16: trato «con lo puesto»
  // v20: por qué hay turnos de menos (lo cuentan el parte y el aviso al empezar)
  G.turnosMenos = [aytoDown() ? 'ayto' : '', G.lostTurn ? 'perdido' : '', (tratoActivo() || {}).id === 'puesto' ? 'trato' : ''].filter(Boolean);
  G.lostTurn = 0;
  if (tiene('campana') && G.idx === TEMPORADA - 1 && !G.campanaDada) { G.campanaDada = true; G.res.madera += CAMPANA_MATERIALES; G.res.piedra += CAMPANA_MATERIALES; }
  G.turn = 1; G.obraUrgente = false; G.alertaHecha = false; G.fondoUsado = 0; G.encargos = 0; G.verbenaHecha = false;
  if (tiene('pazSocial')) G.res.moral = Math.min(100, G.res.moral + PAZ_SOCIAL_MORAL);   // v19: aquí, y no tras el desastre
  montarParte();
  // T-19, maestras: pronóstico perfecto (el sondeo se hace solo y gratis) y blindaje total (contrafuerte
  // en la casa con más familias por 1 de piedra; aguanta un golpe, aunque tengas el contrafuerte doble)
  if (tiene('pronostico')) { G.sondeoHecho = true; G.fc.pFav = 100; G.fc.acierta = true; G.fc.pReal = 100; G.fc.hist = [100]; G.fc.histFav = [100]; G.obraUrgente = true; }
  if (tiene('blindajeTotal')) G.tiles.map((x, i) => x.t === 'C' && !x.contra && !x.dmg ? i : -1).filter(i => i >= 0)
    .sort((a, b) => familias(G.tiles[b]) - familias(G.tiles[a]) || a - b).slice(0, BLINDAJE_CASAS)
    .forEach(i => { if (G.res.piedra >= 1) { G.res.piedra -= 1; G.tiles[i].contra = 1; } });
  G.busy = []; G.sel = null; G.msg = ''; G.lastAgri = false;
  // T-19, alerta temprana (meteoróloga): un turno más en cada preparación, por 3 de comida
  if (tiene('alertaTemprana') && G.res.comida >= ALERTA_COMIDA) { G.maxTurns++; G.res.comida -= ALERTA_COMIDA; G.alertaHecha = true; }
  // la moral baja quita brazos (con el azar de los impactos, para no tocar el del calendario)
  const nDes = desanimados(G.res.moral);
  G.desanimados = nDes ? shuffle(G.workers.filter(w => !w.gone && !w.inj), RI).slice(0, nDes).map(w => w.id) : [];
  cleanAlloc();
  if (G.paperwork) { const f = freeWorkers(); if (f.length) G.busy.push(pick(f, RI).id); G.paperworkId = G.busy[0]; G.paperwork = false; } else G.paperworkId = null;
}

// El parte del desastre G.idx, en el turno actual.
function montarParte() {
  const s = G.schedule[G.idx];
  G.fc = {
    real: s.types, decoy: s.decoy, u: s.u,
    uFallo: s.uFallo != null ? s.uFallo : 0, uVuelco: s.uVuelco,
    uTexto: s.uTexto || [0, 0],
    pFav: 0, pReal: 0, acierta: true, hist: [], histFav: [], I: s.I, lvl: obsLevel()
  };
  G.sondeoHecho = false;
  afinarPrevision();
}

// T-19, ventana de calma (meteoróloga): el desastre que viene y el siguiente cambian de orden. La
// intensidad se queda en su sitio (la del puesto), así se afronta antes el suave con más tiempo para el
// gordo. El calendario sigue teniendo los mismos 8 desastres.
export function permutarDesastre() {
  const a = G.schedule[G.idx], b = G.schedule[G.idx + 1];
  if (!a || !b) return;
  for (const k of ['types', 'decoy', 'u', 'uFallo', 'uVuelco', 'uTexto']) { const v = a[k]; a[k] = b[k]; b[k] = v; }
  montarParte();
}
