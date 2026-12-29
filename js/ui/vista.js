// El dibujo: una función render() que rehace el HTML según la fase de la partida.
// Aquí no hay reglas del juego, sólo lectura del estado (G) y texto de i18n/es.json.
import { TOWNS } from '../../data/pueblos.js';
import { ALCALDES } from '../../data/alcaldes.js';
import { DIS } from '../../data/desastres.js';
import { OFICIOS, JOBS } from '../../data/gente.js';
import { BUILD, BG, ICON } from '../../data/casillas.js';
import { TEMPORADA, VECINOS_MINIMOS, VECINOS_CASA_DANADA, VECINOS_INICIO, MURO_LADERA, ESCALONADO_LADERA, HERIDO_DINERO, TALAR_BOSQUE, ENCARGO_PIEDRA, EVAC_RAPIDA_EXTRA, REPOBLAR_BOSQUES, VOLUNTARIOS_LADERA, MEDALLA_PLATA, MEDALLA_ORO, MEMORIA_BONUS,
  AGRICULTOR_GRANJA_BONUS, GRANJA_REFORZADA_COMIDA,
  TESORERO_RECAUDAR_BONUS, VERBENA_PREP, LADERA_TALAR, LADERA_CANTERA, LADERA_CANTERO } from '../../data/balance.js';
import { cap, esc, ao, pl, todayKey } from '../util.js';
import { t, existe } from '../i18n.js';
import { G, T, townName, ofName, aytoDown, obsOk, granjasOk, granjasReforzadasOk, availableWorkers, freeWorkers, W, jefe, contraVisto, heridosTrabajan, tratoActivo, tiene } from '../estado.js';
import { familias, costeRefugio, plazasUsadas, plazasRefugio, plazasUno, refugioOk, idxRefugio } from '../casas.js';
import { aguantePararrayos, vecinosCasaDanada } from '../desastres.js';
import { ACTIONS, costLabel, costLabelObra, planObra, construccion, nombreConstruccion } from '../acciones.js';
import { production, moralRecaudar, puedeTrabajar, maderaTalar, comidaReforzada, porQueMenosTurnos } from '../turnos.js';
import { riskMap, tileRisks, tileState, riesgoLaderaParte } from '../riesgo.js';
import { retoDelDia, desastresVistos } from '../partida.js';
import { PROG, unlockedTown, unlockedAlc, unlockedTema, retoSinGastar } from '../progreso.js';
import { TEMAS } from '../../data/temas.js';
import { AJUSTES, temaVisible } from './temas.js';
import { leerResumenGuardado, falloGuardado } from '../guardado.js';
import { CAPS } from '../ranking.js';
import { nombreTrato, objetivoTrato } from '../tratos.js';
import { REGALO } from '../../data/tratos.js';
import { VERSION } from '../../data/novedades.js';
import { lineChart, barChart } from './graficos.js';
import { peticiones, peticionPendiente, promesas, cumplida, evitaTrabajo, aPuntoDeFallar, textoPeticion, objetivoPeticion, comoPeticion, vozSuelta, persona, vecinoDe, confianza, cronica, ganas } from '../vecinos.js';
import { PALABRA } from '../../data/vecinos.js';
import { cara, gesto } from './caras.js';

// Estado de la pantalla (no es de la partida): qué pantalla, reglas desplegadas, elección en «Nueva temporada».
export const UI = {screen:'menu', howto:false, town:'villarrio', alc:'ingeniera', persona:null, mapa3d:false, velImpacto:1, tab:'obras', vistaTema:null, confirma:null, ultimaObra:null};   // ultimaObra: la última obra elegida, para reconocerla al volver a la lista

const u = (k, v) => t('ui.' + k, v);
const nombreAlc = (a) => t('alcaldes.' + a.id + '.nombre');
const tituloAlc = (a) => t('alcaldes.' + a.id + '.titulo');
const avisoTipo = (k, uT) => {
  if (uT == null) return t('desastres.' + k + '.aviso');
  const idx = Math.floor(uT * 4) % 4;
  return existe('desastres.' + k + '.avisos.' + idx) ? t('desastres.' + k + '.avisos.' + idx) : t('desastres.' + k + '.aviso');
};
const optName = (types, uT) => types.map(k => avisoTipo(k, uT)).join(' + ');
const nombreDesastres = (types) => types.map(k => t('desastres.' + k + '.nombre')).join(' + ');

function ranking() {
  if (!CAPS.db) return '';
  let h = '<div class="card"><div class="label" style="margin-bottom:8px">' + u('ranking.titulo') + '</div>';
  if (CAPS.boardState === 'loading') h += '<div class="muted" style="font-size:13px">' + u('ranking.cargando') + '</div>';
  else if (CAPS.boardState === 'timeout' || CAPS.boardState === 'error') h += '<div class="muted" style="font-size:13px">' + u('ranking.error') + '</div>';
  else if (!CAPS.board || !CAPS.board.length) h += '<div class="muted" style="font-size:13px">' + u('ranking.vacio') + '</div>';
  else h += '<div class="board">' + CAPS.board.map((r, i) => '<div class="r' + (r.id === CAPS.uid ? ' me' : '') + '"><span class="pos-n">' + (i + 1) + '</span><span style="flex:1">' + esc(r.name || u('ranking.alguien')) + '</span><span class="muted" style="font-size:12px">' + (r.won ? u('ranking.gano') : u('ranking.desastre', {n: (r.idx || 0) + 1})) + '</span><b>' + r.score + '</b></div>').join('') + '</div>';
  return h + '</div>';
}

function svg(x) { return '<svg class="ic" viewBox="0 0 28 28" aria-hidden="true">' + ICON[x] + '</svg>'; }

// Con el mapa 3D activo el HTML sólo deja un hueco: js/ui/mapa3d.js pone ahí su lienzo (que no se rehace).
// v16: la casilla que hay que salvar en el trato (el ofrecido o el que está en marcha)
export const objetivoEn = (i) => { const o = G.tratoOferta || tratoActivo(); return !!o && o.casa === i; };
function mapHTML(mode) {
  if (UI.mapa3d) return '<div class="mapa3d" data-modo="' + mode + '"></div>';
  const ov = {};
  if (mode === 'impact') G.impact.events.slice(0, G.impact.shown).forEach(e => (e.tiles || []).forEach(([i, k]) => { (ov[i] = ov[i] || new Set()).add(k); }));
  const a = G.sel ? ACTIONS[G.sel] : null;
  const heat = G.heat && (mode === 'prep' || mode === 'view') && G.fc ? riskMap() : null;
  let h = '<div class="map">';
  G.tiles.forEach((x, i) => {
    const o = ov[i] || new Set();
    const snap = mode === 'impact' ? G.snapTiles[i] : x;
    const base = mode === 'impact' && (o.has('ruinas') || o.has('solar')) ? {t: o.has('solar') ? 'V' : 'U', dmg: false} : snap;
    const dmgShown = mode === 'impact' ? (base.t === snap.t && (base.dmg || o.has('dmg'))) : x.dmg;
    let cls = 'tile' + (dmgShown && BUILD.has(base.t) ? ' broken' : '');
    let canPick = false;
    if (mode === 'prep' && a) { canPick = a.valid(x, i); cls += canPick ? ' pick' : ' nopick'; }
    const clickable = mode !== 'impact';
    if (clickable) cls += ' click';
    if (clickable && G.insp === i) cls += ' insp';
    if (heat && !BUILD.has(x.t)) cls += ' heatdim';
    const label = canPick ? ' aria-label="' + u('mapa.accionAqui', {accion: nombreConstruccion(construccion(G.sel, x))}) + '"' : ' aria-label="' + t('casillas.' + base.t + '.nombre') + '"';
    h += '<button class="' + cls + '" style="background:' + BG[base.t] + '" data-tile="' + i + '"' + (clickable ? '' : ' disabled') + label + '>';
    h += svg(base.t);
    const contra = BUILD.has(base.t) ? contraVisto(i) : 0;
    if (contra) h += '<div class="contra' + (contra > 1 ? ' doble' : '') + '"></div><div class="badge b-contra">' + contra + '</div>';
    if (objetivoEn(i)) h += '<div class="trato-marca"></div><div class="badge b-trato">★</div>';
    if (x.solera && base.t === 'C') h += '<div class="badge b-solera">♥</div>';
    if (x.dique) h += '<div class="dique' + (x.cheap ? ' cheap' : '') + '"></div>';
    if (x.muro) h += '<div class="muro"></div>';
    if (x.sacos && mode !== 'impact') h += '<div class="sacos"></div>';
    ['flood','fire','slide','snow','bolt'].forEach(k => { if (o.has(k)) h += '<div class="ov ' + k + '"></div>'; });
    if (heat && BUILD.has(x.t)) { const r = heat[i]; if (r >= 0.02) h += '<div class="ov heat" style="background:rgba(176,52,14,' + (0.18 + 0.7 * Math.min(1, r)).toFixed(2) + ')"><span>' + Math.round(r * 100) + '%</span></div>'; }
    if (x.rayo) h += '<div class="badge b-rayo"><svg width="8" height="10" viewBox="0 0 10 12" aria-hidden="true"><path d="M6 0 L1 7 L5 7 L4 12 L9 5 L5 5 Z" fill="#23262B"/></svg></div>';
    if (x.evac && mode !== 'impact') h += '<div class="badge b-evac">E</div>';
    if (x.reforzada && x.t === 'G') h += '<div class="badge b-ref">+</div>';
    if (mode !== 'impact' && familias(x) >= 2) h += '<div class="badge b-fam" title="' + esc(t('estado.familias', {n: 2, s: 's'})) + '">2</div>';
    if (dmgShown && BUILD.has(base.t)) h += '<div class="badge b-dmg">✕</div>';
    else if (o.has('ok')) h += '<div class="badge b-ok">✓</div>';
    if (mode === 'prep') { for (const k in G.WORK) if (G.WORK[k] === i && G.alloc[k].length) h += '<div class="badge b-work">' + G.alloc[k].length + '</div>'; }
    h += '</button>';
  });
  return h + '</div>';
}

// El parte es seguro: por un sondeo o porque llega el jefe, que está anunciado.
const parteSeguro = () => (G.fc.pFav ?? 0) >= 100;
// (v17: lo que tiene un 0 % no se enseña: con el jefe salía el mismo desastre dos veces, al 100 % y al 0 %)
function forecastOptions() {
  const f = G.fc, uT = f.uTexto || [0, 0];
  return [[f.real, f.pReal, f.hist[0], true, uT[0]], [f.decoy, 100 - f.pReal, 100 - f.hist[0], false, uT[1]]].filter(o => o[1] > 0).sort((a, b) => b[1] - a[1]);
}
// «55 % → 70 %» si la previsión ya se ha afinado desde el primer turno.
const pctAfinado = (p, p0) => (p0 != null && p0 !== p ? p0 + '% → ' : '') + p + '%';
// Precisión con sus fuentes (T-12 §B.6): «Precisión media · Observatorio ✓ · Radar ✗ · Meteoróloga ✗».
function precisionHTML() {
  const f = G.fc, fu = f.fuentes || {}, ok = (b) => b ? '✓' : '✗';
  return u('parte.precisionFuentes', {precision: u('parte.nivel.' + f.lvl), obs: ok(fu.obs), radar: ok(fu.radar), alc: ok(fu.alc)});
}
function comentarioParte() {
  const f = G.fc, conf = f.pFav ?? Math.max(f.pReal, 100 - f.pReal);
  if (G.sondeoHecho) return u('parte.comentario.sondeo');
  if (conf >= 100) return u('parte.comentario.jefe');
  if (f.vuelco) return u('parte.comentario.vuelco');
  if (!obsOk() && f.lvl === 1) return u('parte.comentario.sinObs');
  if (conf < 65) return u('parte.comentario.duda');
  if (conf < 80) return u('parte.comentario.media');
  if (conf < 92) return u('parte.comentario.alta');
  return u('parte.comentario.segura');
}
function forecastBars() {
  const vistos = desastresVistos();
  return forecastOptions().map(([k, p, p0, , uT]) => {
    const conocido = k.some(x => vistos.has(x));
    return '<div style="display:flex;flex-direction:column;gap:4px"><div class="row" style="font-size:14px"><span>' + optName(k, uT)
      + (k.length > 1 ? ' <span class="chip" style="background:#7A5A9E;font-size:10px;padding:2px 7px">' + u('combinado') + '</span>' : '')
      + (conocido ? ' <span class="chip" style="background:#55636E;font-size:10px;padding:2px 7px">' + u('parte.conocido') + '</span>' : '')
      + '</span><b>' + pctAfinado(p, p0) + '</b></div><div class="bar"><div style="width:' + p + '%;background:' + DIS[k[0]].color + '"></div></div></div>';
  }).join('');
}

const LADERA_AVISO = 0.2;   // desde qué probabilidad de deslizamiento se avisa
const MORAL_AVISO = 25;     // con esta moral o menos
const CASAS_AVISO = 3;      // y a cuántas casas dañadas de perder
// Cuántas casas dañadas sin evacuar bastan para quedarse por debajo del mínimo de vecinos.
const casasHastaPerder = () => Math.floor(Math.max(0, G.res.pop - VECINOS_MINIMOS) / vecinosCasaDanada()) + 1;
function warnings() {
  const w = [];
  // v17: por qué se pierde casi siempre, avisado antes de que pase
  const casas = casasHastaPerder();
  if (casas <= CASAS_AVISO) w.push(u(casas <= 1 ? 'warn.vecinos1' : 'warn.vecinos', {n: G.res.pop, minimo: VECINOS_MINIMOS, casas}));
  if (G.res.moral <= MORAL_AVISO) w.push(u('warn.moral', {n: G.res.moral}));   // v18: también se pierde por aquí
  if (aytoDown()) w.push(u('warn.ayto'));
  const dm = G.tiles.filter(x => x.dmg).length;
  if (dm) w.push(u('warn.danados', {n: dm, s: pl(dm)}));
  const pLadera = G.fc ? riesgoLaderaParte() : 0;   // v17: la probabilidad de verdad, y avisa antes
  if (pLadera >= LADERA_AVISO) w.push(u('warn.ladera', {n: Math.round(pLadera * 100)}));
  if (G.res.comida < Math.ceil(G.res.pop / 6)) w.push(u('warn.comida'));
  if (G.dry) w.push(u('warn.seca'));
  if (G.dryFarm) w.push(u('warn.granjas'));
  if (G.cheapDique) w.push(u('warn.constructor'));
  if (plazasUsadas()) { const c = G.tiles.reduce((s, x) => s + (x.evac ? costeRefugio(x) : 0), 0); w.push(u(c ? 'warn.refugio' : 'warn.refugioPagado', {n: plazasUsadas(), total: plazasRefugio(), comida: c})); }
  if (idxRefugio() >= 0 && !refugioOk()) w.push(u('warn.refugioDanado'));
  const inj = G.workers.filter(v => v.inj && !v.gone);
  if (inj.length) w.push(u(heridosTrabajan() ? 'warn.heridosTrabajan' : (G.alc === 'enfermera' ? 'warn.heridosEnfermera' : 'warn.heridos'), {a: inj.length > 1 ? 'os' : ao(inj[0]), nombres: inj.map(v => v.name).join(', ')}));
  const des = G.desanimados.map(W).filter(Boolean);
  if (des.length === 1) w.push(u('warn.desanimado', {nombre: des[0].name, a: ao(des[0])}));
  else if (des.length > 1) w.push(u('warn.desanimados', {nombres: des.map(s => s.name).join(t('ui.y'))}));
  return w.map(x => '<div class="warnline">' + x + '</div>').join('');
}

const heatBtn = () => '<button class="heatbtn' + (G.heat ? ' on' : '') + '" data-heat="1">' + u(G.heat ? 'riesgo.ocultar' : 'riesgo.ver') + '</button>';
const heatLegend = () => G.heat ? '<div class="muted" style="font-size:12px;line-height:1.4">' + u('riesgo.leyenda') + '</div>' : '';

function personStatus(w) {
  if (w.gone) return {code:'ido', text:u('persona.ido')};
  if (w.inj && !(heridosTrabajan() && G.phase === 'prep')) return {code:'fuera', text:u('persona.herido', {a: ao(w)})};
  if (G.desanimados.includes(w.id)) return {code:'fuera', text:u('persona.desanimado', {a: ao(w)})};
  if (w.id === G.paperworkId && G.turn === 1 && G.busy.includes(w.id)) return {code:'fuera', text:u('persona.papeleo')};
  for (const k in G.alloc) if (G.alloc[k].includes(w.id)) return {code:'trabaja', text:t('trabajando.' + k)};
  if (G.busy.includes(w.id)) return {code:'obra', text:u('persona.construyendo')};
  return {code:'libre', text:u('persona.libre')};
}
// Iconos de trabajo (SVG de trazo, 14 px) para la esquina del avatar.
const ICONO_TRABAJO = {
  talar:'<path d="M12 21v-6M12 3 6 12h3l-3 4h12l-3-4h3z"/>',
  cantera:'<path d="M3 18 8 8l5 3 4-5 4 12z"/>',
  granja:'<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
  recaudar:'<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.5c0-1.2 1.2-2 2.5-2s2.5.8 2.5 2-1.2 1.6-2.5 2-2.5.8-2.5 2 1.2 2 2.5 2 2.5-.8 2.5-2"/>',
  obra:'<path d="M14 4 20 10 17 13 11 7zM12 9 4 17 7 20 15 12"/>'
};
const iconoTrabajo = (k) => '<span class="wi" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONO_TRABAJO[k] + '</svg></span>';

// v20: los vecinos con historia. Una persona que habla: su cara y lo que dice.
const habla = (w, texto, g, extra) => '<div class="habla"><span class="av" style="border-color:' + OFICIOS[w.of].color + '">' + cara(w, g) + '</span><div class="bocadillo"><b>' + esc(w.name) + '</b>' + (extra ? '<span class="de">' + esc(extra) + '</span>' : '') + '<p>«' + esc(texto) + '»</p></div></div>';
const quienEs = (id) => t('vecinos.' + id + '.de');
const relacion = (id) => t('vecinos.relacion.' + confianza(id));
// En la ficha de la persona: quién es, qué piensa de ti y lo que ha pasado entre los dos.
function historiaDe(w) {
  const id = vecinoDe(w); if (!id) return '';
  const suyo = (G.diario || []).filter(d => d.quien === id);
  return '<div class="historia"><div>' + esc(quienEs(id)) + '</div><div class="rel r-' + gesto(w) + '">' + relacion(id) + '</div>' + (ganas(w) ? '<div>' + u(ganas(w) > 0 ? 'vecinos.rinde' : 'vecinos.rindeMenos', {dinero: PALABRA.rindeDinero}) + '</div>' : '') + (confianza(id) < 0 ? '<div class="neg"><b>' + u('vecinos.seIra') + '</b></div>' : '')
    + suyo.map(d => '<div class="muted">' + u('cronica.suceso', {n: d.n, lista: t('cronica.' + d.tipo + '.' + d.res, {nombre: esc(w.name), desastre: d.k ? t('vecinos.viene.' + d.k) : ''})}) + '</div>').join('') + '</div>';
}
// Alguien llama a la puerta: ocupa el panel hasta que contestas.
function peticionHTML() {
  const l = peticiones(), dos = l.length > 1;
  let h = '<div class="label">' + u(dos ? 'vecinos.llamanDos' : 'vecinos.llama') + '</div>' + (dos ? '<div class="muted elige">' + u('vecinos.elige') + '</div>' : '');
  l.forEach((p, i) => {
    const w = persona(p.quien);
    h += '<div class="card peticion' + (dos ? ' corta' : '') + '">' + habla(w, textoPeticion(p, dos), 'pide', quienEs(p.quien)) + '<div class="haria"><b>' + objetivoPeticion(p) + '.</b> ' + (ACTIONS[p.tipo] && p.tipo !== 'reparar' ? '<span class="muted">' + u('vecinos.cuesta', {coste: costLabelObra(p.tipo)}) + '</span>' : (dos ? '' : '<span class="muted">' + comoPeticion(p) + '</span>')) + (confianza(p.quien) < 0 ? '<div class="neg"><b>' + u('vecinos.seIra') + '</b></div>' : '') + '</div>'
      + (dos ? '<button class="btn" data-pet="' + i + '">' + u('vecinos.siA', {nombre: esc(w.name)}) + '</button>' : '') + '</div>';
  });
  const m = PALABRA.moral;
  return h + '<div class="muted pesa">' + u('vecinos.siCumples', {n: '+' + m.cumplido}) + ' ' + u('vecinos.siFallas', {n: '−' + -m.roto}) + '</div>';
}
const peticionBotones = () => peticiones().length > 1 ? '<button class="btn ghost" data-pet="-1">' + u('vecinos.ninguno') + '</button>'
  : '<div class="dos-btn"><button class="btn ghost" data-pet="-1">' + u('vecinos.no') + '</button><button class="btn" data-pet="0">' + u('vecinos.si') + '</button></div>';
// La palabra que has dado, a la vista hasta el desastre, y cómo va.
function lineaPromesas() {
  return promesas().map(p => {
    const ok = cumplida(p), evita = !!evitaTrabajo(p), avisa = ok && G.phase === 'prep' && aPuntoDeFallar(p);
    const est = avisa ? 'cuidado' : (ok ? (evita && G.phase === 'prep' ? 'vasBien' : 'hecho') : (p.fallado || G.phase !== 'prep' ? 'rota' : 'pendiente'));
    return '<div class="promesa ' + est + '"><b>' + u('vecinos.promesa', {nombre: esc(persona(p.quien).name)}) + '</b> <span>' + objetivoPeticion(p) + '</span> · <i>' + u('vecinos.' + est) + '</i></div>';
  }).join('');
}
const vozHTML = () => { const v = vozSuelta(); return v ? habla(persona(v.quien), v.texto) : ''; };
const GESTO_RES = {cumplido: 'contento', cumplidoGolpe: 'normal', sorpresa: 'contento', roto: 'dolido', rotoGolpe: 'dolido', negadoGolpe: 'dolido'};
const efectoRes = (r) => r.moral || r.seFue ? '<div class="efecto">' + [r.moral ? '<b class="' + (r.moral > 0 ? 'pos' : 'neg') + '">' + u('vecinos.efecto', {n: (r.moral > 0 ? '+' : '−') + Math.abs(r.moral)}) + '</b>' : '', r.seFue ? '<b class="neg">' + u('vecinos.yVecino') + '</b>' : ''].filter(Boolean).join(' ') + '</div>' : '';
const reaccionesHTML = () => (G.reacciones || []).map(r => '<div class="card reaccion">' + habla(persona(r.quien), r.texto, GESTO_RES[r.res], r.seFue ? '' : relacion(r.quien)) + efectoRes(r) + '</div>').join('');
function cronicaHTML() {
  const c = cronica(); if (!c) return '';
  let h = '<div class="card cronica"><h2>' + u('cronica.titulo', {pueblo: townName()}) + '</h2><p>' + u(G.lost ? 'cronica.perdio' : 'cronica.gano', {total: TEMPORADA, n: G.idx + 1}) + '</p>';
  h += c.sucesos.length ? c.sucesos.map((d, i) => '<div class="suceso">' + (i && c.sucesos[i - 1].n === d.n ? '' : '<span class="label">' + u('cronica.suceso', {n: d.n, lista: nombreDesastres(d.types)}) + '</span>') + '<p>' + esc(d.texto) + '</p></div>').join('') : '<p>' + u('cronica.nada') + '</p>';
  h += '<h3>' + u('cronica.ahora') + '</h3>' + c.finales.map(f => { const w = persona(f.quien); return '<div class="final e-' + f.estado + '"><span class="av" style="border-color:' + OFICIOS[w.of].color + '">' + cara(w, f.estado === 'bien' ? 'contento' : (f.estado === 'mal' ? 'dolido' : 'normal')) + '</span><p>' + esc(f.texto) + '</p></div>'; }).join('');
  return h + '</div>';
}

// Franja de avatares: enseña quién está libre y en qué trabaja cada cual (no se asigna a mano).
function peopleHTML() {
  const vivos = G.workers.filter(w => !w.gone);
  let h = '<div class="people">' + vivos.map(w => {
    const st = personStatus(w);
    const job = st.code === 'trabaja' ? Object.keys(G.alloc).find(k => G.alloc[k].includes(w.id)) : (st.code === 'obra' ? 'obra' : null);
    const cls = 'person' + (st.code === 'fuera' ? ' out' : '') + (job ? ' busy' : '') + (UI.persona === w.id ? ' sel' : '');
    const aria = u('persona.aria', {nombre: w.name, oficio: ofName(w), estado: st.text});
    return '<button class="' + cls + '" data-person="' + w.id + '" aria-label="' + esc(aria) + '" aria-pressed="' + (UI.persona === w.id) + '"><span class="av" style="border-color:' + OFICIOS[w.of].color + '">' + cara(w) + (job ? iconoTrabajo(job) : '') + '</span><span class="nm">' + esc(w.name) + (w.temp ? '*' : '') + '</span></button>';
  }).join('') + '</div>';
  const sel = UI.persona ? vivos.find(w => w.id === UI.persona) : null;
  if (sel) {
    h += '<div class="pcard">' + historiaDe(sel) + '<div><b>' + esc(sel.name) + '</b> · ' + ofName(sel) + (sel.temp ? u('persona.temporal') : '') + '</div>'
      + '<div>' + t('oficios.' + sel.of + '.desc') + '</div>'
      + '<div><b>' + personStatus(sel).text + '</b></div>'
      + '<div class="muted">' + u('persona.casa', {a: ao(sel)}) + '</div></div>';
  } else h += '<div class="muted" style="font-size:12.5px">' + u('prep.ayudaGente') + '</div>';
  return h;
}

// Ficha de la casilla tocada.
function infoHTML() {
  if (G.insp == null) return '<div class="muted" style="font-size:12.5px;text-align:center">' + u('ficha.toca') + '</div>';
  const i = G.insp, x = T(i);
  const st = tileState(i), risks = tileRisks(i);
  const acts = Object.keys(ACTIONS).filter(k => ACTIONS[k].valid(x, i));
  const work = ['B','L','G','A'].includes(x.t) ? u('ficha.trabajo.' + x.t) : null;
  let h = '<div class="info"><div class="row"><div style="display:flex;gap:10px;align-items:center"><div class="sw" style="background:' + BG[x.t] + '">' + svg(x.t) + '</div><h3 style="font-size:17px">' + t('casillas.' + x.t + '.nombre') + '</h3></div><button class="x" data-close="1" aria-label="' + u('ficha.cerrar') + '">✕</button></div>';
  if (st.length) h += '<div style="display:flex;gap:6px;flex-wrap:wrap">' + st.map(s => '<span class="tag' + (s.bad ? ' bad' : '') + '">' + esc(s.text) + '</span>').join('') + '</div>';
  h += '<div style="font-size:13.5px;line-height:1.45">' + t('casillas.' + x.t + '.que') + '</div>';
  if (BUILD.has(x.t) && (G.phase === 'prep' || G.phase === 'forecast')) { const r = Math.round(riskMap()[i] * 100); h += '<div style="font-size:13px"><b>' + u('ficha.riesgo', {n: r}) + '</b> <span class="muted">' + u('ficha.segunPrevision') + '</span></div>'; }
  if (work || acts.length) {
    h += '<div class="label">' + u('ficha.quePuedes') + '</div>';
    if (work) h += '<div style="font-size:13px;line-height:1.4">' + work + '</div>';
    if (acts.length) {
      if (G.phase === 'prep') h += '<div style="display:flex;gap:6px;flex-wrap:wrap">' + acts.map(k => '<button class="doat" data-doat="' + k + '">' + (k === 'dique' ? nombreConstruccion(construccion(k, x)) : t('acciones.' + k + '.nombre')) + ' <span>' + costLabelObra(k, i) + '</span></button>').join('') + '</div>';
      else h += '<div style="font-size:13px;line-height:1.4">' + acts.map(k => t('acciones.' + k + '.nombre') + ' (' + costLabel(ACTIONS[k], x) + ')').join(' · ') + ' <span class="muted">' + u('ficha.enPreparacion') + '</span></div>';
    }
  }
  if (risks.length) h += '<div class="label">' + u('ficha.quePasar') + '</div><div class="log">' + risks.map(([k, s]) => '<div class="e k-' + k + '" style="font-size:13px;animation:none"><div class="dot"></div><div>' + s + '</div></div>').join('') + '</div>';
  return h + '</div>';
}

// La mejor medalla de un pueblo, como etiqueta pequeña (nada si aún no tiene).
const medallaChip = (m) => m ? ' <span class="chip medalla-chip m-' + m + '">' + u('medallas.' + m) + '</span>' : '';

const topOf = (o) => { const ks = Object.keys(o).filter(k => o[k] > 0).sort((a, b) => o[b] - o[a]); return ks.length ? [ks[0], o[ks[0]]] : null; };

function menuHTML() {
  const dk = todayKey(), dia = retoDelDia(dk), dTown = dia.town, dAlc = ALCALDES.find(a => a.id === dia.alc);
  const sav = leerResumenGuardado();
  let h = '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px"><div class="label">' + u('menu.prototipo') + ' · v' + VERSION + ' · <a class="enlace" href="privacidad.html">' + u('menu.privacidad') + '</a></div><h1 style="font-size:34px">' + u('titulo') + '</h1><div class="muted" style="font-size:15px">' + u('menu.subtitulo', {n: TEMPORADA}) + '</div></div>';
  if (falloGuardado) h += '<div class="warnline">' + (falloGuardado === 'guardar' ? u('menu.falloGuardar') : u('menu.falloCargar')) + '</div>';
  if (sav) {
    const sAlc = ALCALDES.find(a => a.id === sav.alc);
    h += '<button class="btn" data-go="continue">' + u('menu.continuar') + '<small>' + u('menu.continuarSub', {pueblo: t('pueblos.' + sav.town + '.nombre'), alcalde: tituloAlc(sAlc), n: Math.min(sav.idx + 1, TEMPORADA), total: TEMPORADA}) + (sav.daily ? u('suf.reto') : '') + '</small></button>';
  }
  h += '<button class="btn' + (sav ? ' ghost' : '') + '" data-go="setup">' + u('menu.nueva') + '<small>' + u('menu.nuevaSub') + '</small></button>';
  h += '<button class="btn ghost" data-go="daily">' + u('menu.reto') + '<small>' + u(retoSinGastar(dk) ? 'menu.retoSub' : 'menu.retoPractica', {pueblo: t('pueblos.' + dTown + '.nombre'), alcalde: tituloAlc(dAlc)}) + '</small></button>';
  h += ranking();
  h += '<button class="btn ghost" data-go="aspecto">' + u('temas.boton') + '<small>' + u('temas.botonSub', {tema: t('temas.' + temaVisible() + '.nombre'), n: TEMAS.filter(m => unlockedTema(m.id)).length, total: TEMAS.length}) + '</small></button>';
  h += '<button class="btn ghost" data-go="howto">' + u(UI.howto ? 'menu.ocultarReglas' : 'menu.comoSeJuega') + '</button>';
  if (UI.howto) h += '<div class="card"><ul class="rules">' + ['aviso','prep','ojo','impacto','casas','refugio','entre','vecinos','tratos','pierdes','medallas'].map(k => '<li>' + u('reglas.' + k, {n: VECINOS_MINIMOS, inicio: VECINOS_INICIO, vecinosCasa: VECINOS_CASA_DANADA, heridoDinero: HERIDO_DINERO, plata: MEDALLA_PLATA.vecinos, plataMoral: MEDALLA_PLATA.moral, oro: MEDALLA_ORO.vecinos, oroMoral: MEDALLA_ORO.moral}) + '</li>').join('') + '</ul></div>';
  const nT = Object.keys(TOWNS).filter(unlockedTown).length, nA = ALCALDES.filter(unlockedAlc).length;
  h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="label">' + u('menu.progreso') + '</div><div style="font-size:14px;line-height:1.5">' + u('menu.progresoDatos', {pueblos: nT, pueblosTotal: Object.keys(TOWNS).length, alcaldes: nA, alcaldesTotal: ALCALDES.length, temporadas: PROG.seasons, mejor: PROG.best || 0}) + '</div>' +
    '<label class="toggle"><input type="checkbox" data-test="1"' + (PROG.test ? ' checked' : '') + '> ' + u('menu.modoPrueba') + '</label></div>';
  return h;
}

// v17: empezar otra temporada borra la que está a medias; se pregunta antes.
function confirmaHTML() {
  const s = UI.confirma && leerResumenGuardado(); if (!s) return '';
  const alc = tituloAlc(ALCALDES.find(a => a.id === s.alc));
  return '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="conf-t"><div class="card modal-c"><div class="row"><h2 id="conf-t" style="font-size:20px">' + u('confirma.titulo') + '</h2><button class="x" data-go="cerrarconfirma" aria-label="' + u('confirma.cerrar') + '">✕</button></div>'
    + '<div style="font-size:14.5px;line-height:1.5">' + u('confirma.texto', {n: Math.min(s.idx + 1, TEMPORADA), total: TEMPORADA, pueblo: t('pueblos.' + s.town + '.nombre'), alcalde: alc.charAt(0).toLowerCase() + alc.slice(1)}) + (s.retoCuenta && s.daily === todayKey() ? ' <b>' + u('confirma.retoCuenta') + '</b>' : '') + '</div>'
    + '<button class="btn" data-go="continue">' + u('confirma.seguir') + '</button><button class="btn ghost" data-go="' + UI.confirma + '" data-seguro="1">' + u('confirma.perder') + '</button></div></div>';
}

function setupHTML() {
  let h = '<div class="row"><h2 style="font-size:22px">' + u('menu.nueva') + '</h2><button class="x" data-go="menu" aria-label="' + u('setup.volver') + '">✕</button></div>';
  h += '<div class="label">' + u('setup.pueblo') + '</div><div style="display:flex;flex-direction:column;gap:8px">';
  Object.keys(TOWNS).forEach(k => {
    const tw = TOWNS[k], ok = unlockedTown(k), nom = t('pueblos.' + k + '.nombre');
    h += '<button class="pick-card' + (UI.town === k ? ' sel' : '') + (ok ? '' : ' locked') + '" ' + (ok ? 'data-town="' + k + '"' : 'disabled') + '><div class="sw" style="background:' + tw.color + '">' + nom.charAt(0) + '</div><div><div class="n">' + nom + ' <span class="muted" style="font-weight:500;font-size:12px">· ' + t('pueblos.' + k + '.tipo') + '</span>' + medallaChip((PROG.medallas || {})[k]) + '</div><div class="dd">' + (ok ? t('pueblos.' + k + '.desc') : u('setup.bloqueado', {cond: t('pueblos.' + k + '.desbloqueo')})) + '</div></div></button>';
  });
  h += '</div><div class="label">' + u('setup.alcalde') + '</div><div style="display:flex;flex-direction:column;gap:8px">';
  ALCALDES.forEach(a => {
    const ok = unlockedAlc(a);
    h += '<button class="pick-card' + (UI.alc === a.id ? ' sel' : '') + (ok ? '' : ' locked') + '" ' + (ok ? 'data-alc="' + a.id + '"' : 'disabled') + '><div class="sw" style="background:' + a.color + '">' + nombreAlc(a).charAt(0) + '</div><div><div class="n">' + tituloAlc(a) + ' <span class="muted" style="font-weight:500;font-size:12px">· ' + nombreAlc(a) + '</span></div><div class="dd">' + (ok ? t('alcaldes.' + a.id + '.desc') : u('setup.bloqueado', {cond: t('alcaldes.' + a.id + '.desbloqueo')})) + '</div></div></button>';
  });
  return h + '</div><button class="btn" data-go="start">' + u('setup.empezar') + '</button>';
}

// ===== Aspecto (T-15): elegir tema. Los bloqueados dicen cómo se consiguen; «Desbloquear todo» los abre. =====
const muestraTema = (m) => '<div class="sw sw-tema" aria-hidden="true">' + m.muestra.map(c => '<span style="background:' + c + '"></span>').join('') + '</div>';
function aspectoHTML() {
  let h = '<div class="row"><h2 style="font-size:22px">' + u('temas.titulo') + '</h2><button class="x" data-go="menu" aria-label="' + u('setup.volver') + '">✕</button></div>';
  h += '<div class="muted" style="font-size:13.5px;line-height:1.45">' + u('temas.intro') + '</div>';
  const tarjeta = (m) => {
    const ok = unlockedTema(m.id), sel = temaVisible() === m.id;
    // v22: tocar uno abre su vista previa, y ahí está el botón para usarlo (o cómo se desbloquea).
    return '<button class="pick-card' + (sel ? ' sel' : '') + (ok ? '' : ' locked') + '" data-vista="' + m.id + '" aria-pressed="' + sel + '">' + muestraTema(m) + '<div><div class="n">' + t('temas.' + m.id + '.nombre') + (m.oscuro ? ' <span class="tag">' + u('temas.oscuro') + '</span>' : '') + (sel ? ' <span class="tag">' + u('temas.puesto') + '</span>' : '') + '</div><div class="dd">' + (ok ? t('temas.' + m.id + '.desc') : u('setup.bloqueado', {cond: t('temas.' + m.id + '.desbloqueo')})) + '</div></div></button>';
  };
  h += '<div class="label">' + u('temas.principales') + '</div><div style="display:flex;flex-direction:column;gap:8px">' + TEMAS.filter(m => m.principal).map(tarjeta).join('') + '</div>';
  h += '<div class="label">' + u('temas.desbloqueables') + '</div><div style="display:flex;flex-direction:column;gap:8px">' + TEMAS.filter(m => !m.principal).map(tarjeta).join('') + '</div>';
  h += '<div class="card"><label class="toggle"><input type="checkbox" data-nocheauto="1"' + (AJUSTES.nocheAuto ? ' checked' : '') + '> ' + u('temas.nocheAuto') + '</label></div>';
  h += '<button class="btn" data-go="menu">' + u('temas.listo') + '</button>';
  // Vista previa: una captura de la partida con ese tema (img/temas/<id>.jpg), con el botón de usarlo.
  if (UI.vistaTema && TEMAS.some(m => m.id === UI.vistaTema)) {
    const nombre = t('temas.' + UI.vistaTema + '.nombre');
    const pie = !unlockedTema(UI.vistaTema) ? '<span class="vt-pie">' + u('setup.bloqueado', {cond: t('temas.' + UI.vistaTema + '.desbloqueo')}) + '</span>'
      : temaVisible() === UI.vistaTema ? '<span class="vt-pie">' + u('temas.enUso') + '</span>'
      : '<button class="btn" data-tema="' + UI.vistaTema + '">' + u('temas.usar') + '</button>';
    h += '<div class="vista-tema" role="dialog" aria-modal="true" aria-label="' + u('temas.vista', {tema: nombre}) + '"><span class="vt-tit">' + u('temas.vista', {tema: nombre}) + '</span>'
      + '<img src="img/temas/' + UI.vistaTema + '.jpg" alt="' + u('temas.vista', {tema: nombre}) + '">' + pie + '<button class="btn ghost" data-cerrarvista="1">' + u('temas.vistaCerrar') + '</button></div>';
  }
  return h;
}

// ===== Pantalla de partida (formato A, T-14): mapa fijo arriba, panel con pestañas y botón fijo abajo =====
// Nada hace scroll salvo el contenido del panel, así el mapa no se pierde nunca de vista.
const f_ = (k, v) => u('formato.' + k, v);
const PESTANAS = ['obras', 'producir', 'gente', 'aviso'];

function cabecera() {
  let s = '<div class="season">';
  for (let i = 0; i < TEMPORADA; i++) s += '<div class="' + (i < G.idx ? 'done' : (i === G.idx ? 'now' : '')) + '"></div>';
  const alc = ALCALDES.find(a => a.id === G.alc);
  const turno = G.phase === 'prep' ? f_('turno', {n: G.turn, total: G.maxTurns}) : '';
  // T-19 fase 2: el jefe del pueblo, visible toda la temporada
  const jf = jefe() ? ' · <b class="hd-jefe">' + u('jefe.cabecera', {nombre: t('jefes.' + jefe().id + '.nombre')}) + '</b>' : '';
  return '<div class="hd"><div class="hd-t"><b>' + townName() + (G.daily ? u('suf.reto') : '') + '</b><span class="muted"> · ' + f_('desastre', {n: Math.min(G.idx + 1, TEMPORADA), total: TEMPORADA}) + turno + '</span><div class="muted hd-alc">' + tituloAlc(alc) + ' (' + nombreAlc(alc) + ')' + jf + '</div></div><button class="menubtn" data-go="menu">' + u('botonMenu') + '</button></div>' + s + '</div>';
}
const EN_PELIGRO = {
  vecinos: () => casasHastaPerder() <= CASAS_AVISO, moral: () => G.res.moral <= MORAL_AVISO + 10,
  comida: () => G.res.comida < Math.ceil(G.res.pop / 6), ladera: () => !!G.fc && riesgoLaderaParte() >= LADERA_AVISO
};
function recursos(proj) {
  const r = G.res, p = proj || {};
  const d = (k, bad) => { const v = p[k]; if (!v) return ''; const isBad = bad ? v > 0 : v < 0; return '<i class="' + (isBad ? 'neg' : 'pos') + '">' + (v > 0 ? '+' : '') + v + '</i>'; };
  // v17: el mínimo de vecinos, siempre a la vista; en rojo cuando ya no aguanta más que un par de casas dañadas
  const todas = [['vecinos', (casasHastaPerder() <= CASAS_AVISO ? '<span class="neg">' + r.pop + '</span>' : r.pop) + '<i class="min">' + u('res.minimo', {n: VECINOS_MINIMOS}) + '</i>'], ['moral', (r.moral <= MORAL_AVISO ? '<span class="neg">' + r.moral + '%</span>' : r.moral + '%') + d('moral')], ['dinero', r.dinero + d('dinero')],
    ['libres', (G.phase === 'prep' ? freeWorkers().length + '/' : '') + availableWorkers().length], ['madera', r.madera + d('madera')], ['piedra', r.piedra + d('piedra')],
    ['comida', r.comida + d('comida')], ['ladera', r.riesgo + d('riesgo', true)]];
  // v20: arriba, lo que gastas al decidir; cómo está el pueblo va en un desplegable. Lo que está en peligro se ve siempre,
  // y al repartir el trabajo (Producir) se ve todo, porque ahí es donde cambia.
  const celda = (k) => { const c = todas.find(x => x[0] === k); return '<div><span class="k">' + f_('res.' + k) + '</span><span class="v">' + c[1] + '</span></div>'; };
  const estado = ['vecinos', 'moral', 'comida', 'ladera'], mal = estado.filter(k => EN_PELIGRO[k]());
  const fila = '<div class="resmini">' + ['libres', 'madera', 'piedra', 'dinero'].map(celda).join('') + '</div>';
  if (G.phase === 'prep' && UI.tab === 'producir' && !G.sel && !peticionPendiente()) return fila + '<div class="resmini estado">' + estado.map(celda).join('') + '</div>';
  // v22 (DB-24): de la ladera, la probabilidad de que se deslice, que es lo que avisa; el desgaste, en el desplegable
  const abierto = AJUSTES.datos;
  return fila + '<button class="estadobtn' + (abierto ? ' on' : '') + (mal.length && !abierto ? ' mal' : '') + '" data-datos="1" aria-expanded="' + abierto + '">'
    + (abierto ? '<span class="resmini estado">' + estado.map(celda).join('') + '</span>'
      : '<span class="tx">' + (mal.length ? mal.map(k => k === 'ladera' ? f_('laderaPeligro', {n: Math.round(riesgoLaderaParte() * 100)}) : f_('res.' + k) + ' <b class="neg">' + todas.find(x => x[0] === k)[1] + '</b>').join(' · ') : f_('verDatos') + ': <span class="muted">' + f_('animo.' + (r.moral >= 70 ? 'alto' : (r.moral >= 50 ? 'medio' : 'bajo'))) + '</span>') + '</span>')
    + '<span class="fl" aria-hidden="true">' + (abierto ? '▴' : '▾') + '</span></button>';
}
function lineaPrevision() {
  return '<div class="prevline"><span class="muted">' + u('prep.prevision') + '</span> ' + forecastOptions().map(([k, p, , , uT]) => optName(k, uT) + ' <b>' + p + '%</b>').join(' · ') + '</div>';
}
// v16: el trato en marcha, siempre a la vista mientras te preparas
function lineaTrato() {
  const o = tratoActivo(); if (!o) return '';
  return '<div class="tratoline"><b>★ ' + esc(nombreTrato(o)) + ':</b> ' + esc(objetivoTrato(o)) + '</div>';
}
function zonaMapa(mode) {
  const riesgo = mode === 'impact' || G.phase === 'regalo' || G.phase === 'trato' ? '' : '<div class="mz-heat">' + heatBtn() + '</div>';
  return '<div class="mapzone">' + mapHTML(mode) + riesgo + '</div>';
}
// v22: qué hace la obra elegida, encima de la lista (que se queda como estaba, sin pasar a una tira de lado).
function barraObra() {
  return '<div class="selbar"><div><b>' + t('acciones.' + G.sel + '.nombre') + '</b> <span class="muted">· ' + costLabelObra(G.sel) + '</span><div class="sb-d">' + descObra(G.sel) + '</div><div class="muted sb-t" style="font-size:11.5px">' + f_('tocaCasilla') + '</div></div></div>';
}
// v17: la descripción de cada obra lleva los números de esta partida (las mejoras los cambian).
function descObra(k) {
  if (k === 'pararrayos' && tiene('cobre')) return t('acciones.pararrayos.descCobre');
  return t('acciones.' + k + '.desc', {rayos: aguantePararrayos(), ladera: tiene('escalonado') ? ESCALONADO_LADERA : MURO_LADERA,
    plazas: plazasUno(), piedra: ENCARGO_PIEDRA, moral: VERBENA_PREP.moral, extra: EVAC_RAPIDA_EXTRA, cuantos: u(tiene('segundoRefugio') ? 'formato.refugioDos' : 'formato.refugioUno'), vecinos: vecinosCasaDanada()});
}
function obrasHTML() {
  const alcColor = (ALCALDES.find(a => a.id === G.alc) || {}).color || '#7A5A9E';
  let h = '<div class="acts">';
  for (const k in ACTIONS) {
    const act = ACTIONS[k];
    if (act.alc && act.alc !== G.alc) continue;
    if ((act.casa || act.alc) && !G.tiles.some((x, i) => act.valid(x, i))) continue;
    const plan = planObra(k);
    h += '<button class="act' + (act.alc ? ' esp' : '') + (G.sel === k ? ' sel' : (!G.sel && UI.ultimaObra === k ? ' ultima' : '')) + (plan.completo ? '' : ' low') + '"' + (act.alc && G.sel !== k ? ' style="border-left-color:' + alcColor + '"' : '') + ' data-act="' + k + '" aria-pressed="' + (G.sel === k) + '"><span class="n">' + t('acciones.' + k + '.nombre') + '</span><span class="c">' + costLabelObra(k) + '</span>'
      + (plan.albanil ? '<span class="d">' + u('prep.ahorra', {nombre: esc(plan.albanil.name), material: t('recursos.' + plan.material)}) + '</span>' : '') + '</button>';
  }
  h += '</div>';
  if (!G.sel) h += '<div class="muted" style="font-size:11.5px">' + f_('ayudaObras') + '</div>';
  return h;
}
function producirHTML() {
  let h = '<div class="jobs">';
  const free = freeWorkers().length;
  const gOk = granjasOk(), bGranja = gOk >= 2 ? 2 : gOk, gRef = granjasReforzadasOk();
  const rindeTalar = maderaTalar() + (G.perks.carpinteros ? 1 : 0);
  const rindeGranja = bGranja > 0 ? bGranja + (G.alc === 'agricultor' ? AGRICULTOR_GRANJA_BONUS : 0) + gRef * comidaReforzada() : 0;
  const rindeDinero = 15 + (G.alc === 'tesorero' ? TESORERO_RECAUDAR_BONUS : 0);
  const rindeMoral = moralRecaudar();   // (v19: con Paz social seguía diciendo −4)
  const yields = {talar:puedeTrabajar('talar') ? u(maderaTalar() < TALAR_BOSQUE ? 'prep.rinde.lena' : 'prep.rinde.talar', {n: rindeTalar, ladera: LADERA_TALAR}) : u('prep.rinde.sinBosques'), cantera:u('prep.rinde.cantera', {ladera: LADERA_CANTERA, cantero: LADERA_CANTERO}), granja:u('prep.rinde.granja', {n: rindeGranja, sequia: G.dryFarm && !gRef ? u('prep.rinde.sequia') : ''}), recaudar:u('prep.rinde.recaudar', {dinero: rindeDinero, moral: rindeMoral})};
  JOBS.forEach(k => {
    const n = t('trabajos.' + k), who = G.alloc[k].map(id => W(id).name).join(', '), cnt = G.alloc[k].length;
    h += '<div class="job' + (cnt ? ' on' : '') + (k === 'talar' || k === 'cantera' ? ' danger' : '') + '"><div class="n">' + n + '</div><div class="y">' + yields[k] + '</div><div class="who">' + esc(who) + '</div><b class="cnt">' + cnt + '</b>'
      + '<button class="half l" data-job="' + k + '" data-d="-1" aria-label="' + esc(u('prep.quitar', {trabajo: n})) + '"' + (cnt ? '' : ' disabled') + '><span aria-hidden="true">−</span></button>'
      + '<button class="half r" data-job="' + k + '" data-d="1" aria-label="' + esc(u('prep.anadir', {trabajo: n})) + '"' + (free > 0 && puedeTrabajar(k) ? '' : ' disabled') + '><span aria-hidden="true">+</span></button></div>';
  });
  return h + '</div><div class="muted" style="font-size:11.5px">' + f_('ayudaProducir') + '</div>';
}
function parteHTML() {
  const f = G.fc, conf = f.pFav ?? Math.max(f.pReal, 100 - f.pReal), vistos = [...desastresVistos()];
  const quedan = Math.max(1, G.maxTurns - G.turn + 1), seguro = parteSeguro();   // v17: los turnos que quedan, contando este
  let h = '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="label">' + u('parte.titulo') + '</div><div class="chip" style="background:#C2531F">' + (quedan === 1 && G.phase === 'prep' ? u('parte.llegaYa') : u('parte.llegaEn', {n: quedan, s: pl(quedan)})) + '</div></div>';
  const jf = jefe(), esJefe = jf && G.idx === TEMPORADA - 1;
  h += '<h2 style="font-size:19px">' + (esJefe ? u('jefe.llega', {nombre: t('jefes.' + jf.id + '.nombre')}) : u('parte.aviso.' + f.I)) + '</h2>' + forecastBars();
  const menos = porQueMenosTurnos(); if (menos) h += '<div class="warnline">' + menos + '</div>';
  if (jf) h += '<div style="font-size:12.5px;line-height:1.45">' + u(esJefe ? 'jefe.esteEs' : 'jefe.aviso', {nombre: t('jefes.' + jf.id + '.nombre'), desc: t('jefes.' + jf.id + '.desc'), n: TEMPORADA - G.idx - 1}) + '</div>';
  h += '<div style="font-size:13px;line-height:1.45">' + comentarioParte() + '</div>';
  h += '<div class="muted" style="font-size:12.5px;line-height:1.45">' + (seguro ? u('parte.intensidadSola', {puntos: '●'.repeat(f.I) + '○'.repeat(3 - f.I)}) : u('parte.intensidad', {puntos: '●'.repeat(f.I) + '○'.repeat(3 - f.I), precision: u('parte.precision.' + f.lvl)})) + '</div>';
  if (!seguro) h += '<div style="font-size:12.5px;line-height:1.45">' + precisionHTML() + '<br><span class="muted">' + (G.phase === 'prep' ? (G.turn < G.maxTurns && conf < 100 ? cap(u('prep.seAfina')) + '.' : '') : u('parte.seAfina')) + '</span></div>';
  if (vistos.length) h += '<div style="font-size:12.5px;line-height:1.45">' + u('parte.memoria', {lista: vistos.map(k => t('desastres.' + k + '.nombre')).join(', '), bonus: MEMORIA_BONUS}) + '</div>';
  if (G.alc === 'meteorologa' && G.schedule[G.idx + 1]) h += '<div style="font-size:12.5px;line-height:1.45">' + u('parte.intuye', {nombre: nombreAlc(ALCALDES.find(a => a.id === 'meteorologa')), que: despues()}) + '</div>';
  return h + '</div>' + tratoEnParte() + warnings() + heatLegend();
}
// v18: las dos opciones del desastre siguiente, sin decir cuál (antes decía la real); el jefe, con su nombre
const despues = () => { const s = G.schedule[G.idx + 1]; return s.jefe ? t('jefes.' + s.jefe + '.nombre') : [s.types, s.decoy].map(x => nombreDesastres(x).toLowerCase()).sort().join(t('ui.o')); };
// v16: regalo inicial y tratos
const tratoEnParte = () => { const o = tratoActivo(); return o ? '<div class="card tratocard"><div class="label">' + u('trato.enMarcha') + '</div><b>' + esc(nombreTrato(o)) + '</b><div style="font-size:13.5px;line-height:1.45">' + esc(objetivoTrato(o)) + ' ' + u('trato.ganas', {premio: t('mejoras.' + o.premio + '.nombre')}) + '</div></div>' : ''; };
function regaloHTML() {
  let h = '<div class="card" style="display:flex;flex-direction:column;gap:6px"><div class="label">' + u('regalo.label') + '</div><h2 style="font-size:21px">' + u('regalo.titulo') + '</h2><div class="muted" style="font-size:13.5px;line-height:1.45">' + u('regalo.intro') + '</div></div>';
  return h + '<div style="display:flex;flex-direction:column;gap:8px">' + G.regalos.map((r, k) => {
    const v = {...REGALO, mejora: r.mejora ? t('mejoras.' + r.mejora + '.nombre') : '', mejoraDesc: r.mejora ? t('mejoras.' + r.mejora + '.desc') : ''};
    const precio = existe('regalos.' + r.id + '.precio') ? '<div class="precio">' + esc(t('regalos.' + r.id + '.precio', v)) + '</div>' : '';
    return '<button class="ev-opt" data-regalo="' + k + '"><div class="n">' + esc(t('regalos.' + r.id + '.nombre')) + '</div><div class="dd">' + esc(t('regalos.' + r.id + '.desc', v)) + '</div>' + precio + '</button>';
  }).join('') + '</div>';
}
function tratoHTML() {
  const o = G.tratoOferta;
  let h = G.msg ? '<div class="goodline">' + G.msg + '</div>' : '';
  h += '<div class="card tratocard"><div class="label">' + u('trato.label') + '</div><h2 style="font-size:21px">' + esc(nombreTrato(o)) + '</h2>'
    + '<div style="font-size:14px;line-height:1.5">' + esc(t('tratos.' + o.id + '.texto', {casa: o.nombre || t('nombres.C')})) + '</div>'
    + '<div class="trato-filas"><div><span class="k">' + u('trato.consigue') + '</span><span>' + esc(objetivoTrato(o)) + '</span></div>'
    + '<div><span class="k">' + u('trato.precio') + '</span><span>' + u(o.id === 'puesto' ? 'trato.precioTurno' : 'trato.precioFuerza') + '</span></div>'
    + '<div><span class="k">' + u('trato.premio') + '</span><span><b>' + t('mejoras.' + o.premio + '.nombre') + '.</b> ' + t('mejoras.' + o.premio + '.desc') + '</span></div></div></div>';
  return h + '<div class="muted" style="font-size:12.5px;line-height:1.4">' + u('trato.nota') + '</div>';
}
// los dos botones, fijos abajo: siempre a la vista
const tratoBotones = () => '<div class="dos-btn"><button class="btn ghost" data-trato="0">' + u('trato.rechazar') + '</button><button class="btn" data-trato="1">' + u('trato.aceptar') + '</button></div>';
function tratoResultadoHTML() {
  const o = tratoActivo(); if (!o || G.lost) return '';
  if (!o.ok) return '<div class="warnline">' + u('trato.fallido', {nombre: esc(nombreTrato(o))}) + '</div>';
  return '<div class="card tratocard"><div class="label">' + u('trato.cumplido', {nombre: esc(nombreTrato(o))}) + '</div><b style="font-size:17px">★ ' + t('mejoras.' + o.premio + '.nombre') + '</b><div style="font-size:13.5px;line-height:1.45">' + t('mejoras.' + o.premio + '.desc') + '</div></div>';
}
const nAvisos = () => (warnings().match(/class="warnline"/g) || []).length;
// La ficha de la casilla tocada sustituye al contenido de la pestaña (con una persona elegida no: su casa sólo se marca).
const fichaAbierta = () => G.insp != null && !UI.persona && !G.sel;
const mensaje = () => G.msg ? '<div class="msg">' + G.msg + '</div>' : '';

function seccion(k) {
  if (k === 'obras') return obrasHTML();
  if (k === 'producir') return producirHTML();
  if (k === 'gente') return peopleHTML();
  return parteHTML();
}

// Contenido del panel y botón fijo de cada fase.
function panelFase() {
  if (G.phase === 'forecast') return {scroll: 'forecast', body: (G.msg ? '<div class="goodline">' + G.msg + '</div>' : '') + (fichaAbierta() ? infoHTML() : '') + parteHTML(), foot: '<button class="btn" data-go="prep">' + u('parte.empezar') + '</button>'};
  if (G.phase === 'impact') {
    const types = G.fc.real, done = G.impact.shown >= G.impact.events.length;
    const prevTxt = u(G.fc.pReal < 50 ? 'impacto.sorpresa' : 'impacto.previsto', {p: G.fc.pReal});
    let b = '<div class="banner mini" style="background:' + DIS[types[0]].color + '"><div class="label" style="color:rgba(255,255,255,.85)">' + u('impacto.titulo', {n: G.idx + 1}) + '</div><b style="font-size:16px">' + u('impacto.nombre', {lista: nombreDesastres(types)}) + '</b> <span style="opacity:.9;font-size:12px">' + prevTxt + '</span></div>';
    if (!done) b += '<div class="row speed-bar"><span class="muted" style="font-size:12px">' + u('impacto.ritmo') + '</span><div class="speed-btns">'
      + '<button class="spd' + (UI.velImpacto === 1 ? ' on' : '') + '" data-speed="1">' + u('impacto.vel1') + '</button>'
      + '<button class="spd' + (UI.velImpacto === 2 ? ' on' : '') + '" data-speed="2">' + u('impacto.vel2') + '</button>'
      + '<button class="spd skip" data-skip="1">' + u('impacto.saltar') + '</button></div></div>';
    // Lo último que ha pasado, arriba: el panel es bajo y así no hay que bajar para verlo.
    b += '<div class="log">' + G.impact.events.slice(0, G.impact.shown).map(e => '<div class="e k-' + e.kind + '"><div class="dot"></div><div>' + e.text + '</div></div>').reverse().join('') + '</div>';
    return {scroll: 'impact', body: b, foot: '<button class="btn" data-go="result"' + (done ? '' : ' disabled') + '>' + u(done ? 'impacto.ver' : 'impacto.espera') + '</button>'};
  }
  if (G.phase === 'regalo') return {scroll: 'regalo', body: regaloHTML(), foot: ''};
  if (G.phase === 'trato') return {scroll: 'trato', body: tratoHTML(), foot: tratoBotones()};
  if (G.phase === 'result') return {scroll: 'result', body: resultHTML(), foot: ''};
  return {scroll: 'event', body: eventHTML(), foot: ''};
}

// El tirador cambia la altura del panel: plegado → normal → grande → plegado, con un toque (sin
// arrastrar, para no chocar con la cámara 3D). Fuera de la preparación, el plegado se ve como normal.
function tirador() {
  const sig = ({plegado: 'normal', normal: 'grande', grande: 'plegado'})[AJUSTES.panel];
  return '<button class="tirador" data-panel="1" aria-label="' + esc(u('panel.aria', {altura: u('panel.' + AJUSTES.panel), siguiente: u('panel.' + sig)})) + '"><span></span></button>';
}

function partidaHTML() {
  const prep = G.phase === 'prep';
  const mode = prep ? 'prep' : (G.phase === 'impact' ? 'impact' : 'view');
  const llaman = prep && peticionPendiente();   // v20: alguien espera tu respuesta
  const grande = G.phase === 'impact', eligiendo = prep && G.sel && !llaman;
  // Altura del panel (T-15): plegado (sólo pestañas y botón; el mapa crece), normal o grande. Plegado
  // sólo en la preparación: en el resto de fases el panel tiene que dejar elegir y leer.
  const alt = grande || eligiendo ? 'normal' : llaman && peticiones().length > 1 ? 'grande' : (AJUSTES.panel === 'plegado' && (!prep || llaman) ? 'normal' : AJUSTES.panel);
  let h = '<div class="shell p-' + alt + (grande ? ' big' : '') + (G.phase === 'impact' ? ' imp' : '') + '">' + cabecera() + recursos(prep ? production() : null) + (prep ? lineaPrevision() : '') + (prep || G.phase === 'impact' ? lineaTrato() + lineaPromesas() : '') + (falloGuardado === 'guardar' ? '<div class="warnline singuardar">' + u('menu.falloGuardarJugando') + '</div>' : '') + zonaMapa(mode) + '<div class="panel">';
  if (llaman) h += '<div class="pbody" data-scroll="peticion">' + peticionHTML() + '</div><div class="foot">' + peticionBotones() + '</div>';
  else if (prep) {
    if (G.sel) h += mensaje() + barraObra() + '<div class="pbody" data-scroll="obras">' + obrasHTML() + '</div>';
    else {
      const n = nAvisos();
      h += tirador();
      h += '<div class="tabs" role="tablist">' + PESTANAS.map(k => '<button class="tab' + (UI.tab === k && !fichaAbierta() ? ' on' : '') + '" role="tab" aria-selected="' + (UI.tab === k && !fichaAbierta()) + '" data-tab="' + k + '">' + f_('pestana.' + k) + (k === 'aviso' && n ? ' <span class="nb">' + n + '</span>' : '') + '</button>').join('') + '</div>';
      h += mensaje();   // fuera de lo que se desliza: si no, al volver de una obra quedaba escondido arriba
      h += '<div class="pbody" data-scroll="' + (fichaAbierta() ? 'ficha' : UI.tab) + '">' + (fichaAbierta() ? infoHTML() : vozHTML() + seccion(UI.tab)) + '</div>';
    }
    // v20: con una obra elegida no se puede terminar el turno (se pasaba sin querer): el botón vuelve a las obras
    if (G.sel) h += '<div class="foot"><button class="btn ghost" data-cancel="1">' + f_('volverObras') + '</button></div>';
    else h += '<div class="foot"><button class="btn" data-go="endturn">' + u(G.turn < G.maxTurns ? 'prep.terminarTurno' : 'prep.terminarEsperar') + '</button></div>';
  } else {
    const p = panelFase();
    if (G.phase !== 'impact') h += tirador();
    h += '<div class="pbody" data-scroll="' + p.scroll + '">' + p.body + '</div>' + (p.foot ? '<div class="foot">' + p.foot + '</div>' : '');
  }
  return h + '</div></div>';
}

function resultHTML() {
  const r = G.res, s = G.snap;
  const dl = (a, b) => { const v = a - b; return v ? ' <span style="font-size:13px" class="' + (v > 0 ? 'pos' : 'neg') + '">' + (v > 0 ? '+' : '') + v + '</span>' : ''; };
  let h = '<div><div class="label" style="color:' + (G.lost ? 'var(--bad)' : 'var(--ok)') + '">' + u(G.lost ? 'resultado.cae' : 'resultado.superado', {n: G.idx + 1}) + '</div><h2 style="font-size:26px">' + u(G.lost ? 'resultado.caeTitulo' : 'resultado.aguantaTitulo', {pueblo: townName()}) + '</h2></div>';
  h += reaccionesHTML();
  h += '<div class="grid2">' +
    '<div class="stat"><div class="k">' + u('res.vecinos') + ' · ' + u('res.minimo', {n: VECINOS_MINIMOS}) + '</div><div class="v">' + r.pop + dl(r.pop, s.pop) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('res.moral') + '</div><div class="v">' + r.moral + '%' + dl(r.moral, s.moral) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('resultado.heridos') + '</div><div class="v">' + r.heridos + '</div></div>' +
    '<div class="stat"><div class="k">' + u('resultado.danados') + '</div><div class="v">' + G.tiles.filter(x => x.dmg).length + '</div></div>' +
    '<div class="stat"><div class="k">' + u('res.comida') + '</div><div class="v">' + r.comida + dl(r.comida, s.comida) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('res.riesgo') + '</div><div class="v">' + r.riesgo + dl(r.riesgo, s.riesgo) + '</div></div></div>';
  if (G.rendidoAhora) h += '<div class="goodline">' + u('trato.noSeRinde') + '</div>';
  h += tratoResultadoHTML();
  if (G.lost) h += '<div class="warnline">' + G.lost + '</div><button class="btn" data-go="finish">' + u('resultado.informe') + '</button>';
  else if (G.idx === TEMPORADA - 1) h += '<div class="goodline">' + u('resultado.ultimo') + '</div><button class="btn" data-go="finish">' + u('resultado.informe') + '</button>';
  else {
    h += '<h3 style="font-size:17px">' + u('resultado.eligeMejora') + '</h3><div style="display:flex;flex-direction:column;gap:8px">';
    // T-19: las propias dicen de qué camino son (y si es la maestra, que se gana al completarlo)
    const etiqueta = (p) => p.alc ? '<div class="muted" style="font-size:11.5px;font-weight:600;color:' + p.sw + '">' + t('caminos.' + p.camino) + (p.maestra ? ' · ' + u('resultado.maestra') : '') + '</div>' : '';
    G.result.offers.forEach(p => { h += '<button class="pick-card" data-perk="' + p.id + '"><div class="sw" style="background:' + p.sw + '"></div><div>' + etiqueta(p) + '<div class="n">' + t('mejoras.' + p.id + '.nombre') + '</div><div class="dd">' + t('mejoras.' + p.id + '.desc', {repoblar: REPOBLAR_BOSQUES, ladera: VOLUNTARIOS_LADERA}) + '</div></div></button>'; });
    h += '</div>';
  }
  return h;
}

function eventHTML() {
  const e = G.event;
  let h = '';
  if (G.msg) h += '<div class="goodline">' + G.msg + '</div>';
  h += '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="label">' + u('evento.mientras') + '</div><h2 style="font-size:22px">' + e.titulo + '</h2><div style="font-size:14.5px;line-height:1.5">' + esc(e.texto) + '</div></div>';
  return h + '<div style="display:flex;flex-direction:column;gap:8px">' + e.opts.filter(o => !o.ok || o.ok()).map((o, k) => '<button class="ev-opt" data-ev="' + k + '"><div class="n">' + o.l + '</div><div class="dd">' + esc(o.d) + '</div></button>').join('') + '</div>';
}

function endHTML() {
  const won = !G.lost, hist = G.stats.hist;
  let h = '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px"><div class="label">' + u('fin.titulo') + (G.daily ? u('suf.reto') : '') + '</div><h1 style="font-size:30px">' + u(won ? 'fin.sobrevive' : 'fin.noAguanta', {pueblo: townName()}) + '</h1><div class="muted" style="font-size:15px">' + u(won ? 'fin.superado' : 'fin.llegaste', {total: TEMPORADA, n: G.idx + 1}) + '</div></div>';
  if (G.lost) h += '<div class="warnline">' + G.lost + '</div>';
  if (G.practica) h += '<div class="warnline">' + u('fin.practica') + '</div>';
  if (G.medalla) h += '<div class="card row medalla m-' + G.medalla + '"><div><div class="label">' + u('fin.medalla') + '</div><div style="font-family:var(--f-t);font-weight:700;font-size:24px">' + u('medallas.' + G.medalla) + '</div><div class="muted" style="font-size:13px">' + u('medallas.' + G.medalla + 'Por', {plata: MEDALLA_PLATA.vecinos, plataMoral: MEDALLA_PLATA.moral, oro: MEDALLA_ORO.vecinos, oroMoral: MEDALLA_ORO.moral}) + '</div></div><div style="text-align:right;font-size:13px">' + (G.practica ? '' : G.medallaNueva ? '<b style="color:var(--ok)">' + u('fin.medallaNueva') + '</b>' : u('fin.medallaMejor', {medalla: u('medallas.' + ((PROG.medallas || {})[G.town] || G.medalla))})) + '</div></div>';
  h += '<div class="card row"><div><div class="label">' + u('fin.puntuacion') + '</div><div style="font-family:var(--f-t);font-weight:700;font-size:34px">' + G.final + '</div></div><div style="text-align:right;font-size:13px" class="muted">' + (G.record ? '<b style="color:var(--ok)">' + u('fin.record') + '</b>' : u('fin.recordActual', {n: PROG.best})) + '</div></div>';
  if (G.unlocked && G.unlocked.length) h += '<div class="goodline"><b>' + u('fin.desbloqueado') + '</b> ' + G.unlocked.join(' · ') + '</div>';
  if (G.daily) { h += G.submitted ? '<div class="goodline">' + u('fin.enRanking') + '</div>' : (G.submitFail ? '<div class="warnline">' + u('fin.rankingFallo') + '</div>' : ''); h += ranking(); }
  const cr = cronicaHTML(), delante = h; h = '';
  const pops = [G.stats.startPop || 40].concat(hist.map(x => x.pop)), morals = [G.stats.startMoral || 70].concat(hist.map(x => x.moral));
  h += '<div class="card chart"><div class="label" style="margin-bottom:6px">' + u('fin.graficaVecinos') + '</div>' + lineChart(pops, '#2A62A0', u('res.vecinos'), Math.max(50, Math.ceil(Math.max(...pops) / 20) * 20)) + '</div>';
  h += '<div class="card chart"><div class="label" style="margin-bottom:6px">' + u('fin.graficaMoral') + '</div>' + lineChart(morals, '#7A5A9E', u('res.moral'), 100) + '</div>';
  h += '<div class="card chart"><div class="label" style="margin-bottom:6px">' + u('fin.graficaDanados') + '</div>' + barChart(hist.map(x => x.dmg)) + '<div class="muted" style="font-size:12px;margin-top:6px">' + hist.map(x => x.n + ': ' + nombreDesastres(x.types)).join(' · ') + '</div></div>';
  const tc = topOf(G.stats.cause), ts = topOf(G.stats.saves), tb = topOf(G.stats.builds);
  h += '<div class="grid2">' +
    '<div class="stat"><div class="k">' + u('fin.masDanio') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + (tc ? cap(t('causas.' + tc[0])) + ' (' + tc[1] + ')' : u('fin.nada')) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('fin.masSalvo') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + (ts ? cap(t('salvaciones.' + ts[0])) + ' (' + ts[1] + ')' : u('fin.suerte')) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('fin.masConstruiste') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + (tb ? nombreConstruccion(tb[0]) + ' (' + tb[1] + ')' : u('fin.nada')) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('fin.tuGente') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + u('fin.gente', {siguen: G.workers.filter(w => !w.gone).length, fueron: G.workers.filter(w => w.gone).length}) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('fin.familias') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + (G.stats.familias || 0) + '</div></div>' +
    '<div class="stat"><div class="k">' + u('fin.ruinas') + '</div><div style="font-weight:600;font-size:14px;margin-top:2px">' + G.tiles.filter(x => x.t === 'U' || x.t === 'V').length + '</div></div></div>';
  const mapa = '<div class="mapwrap">' + mapHTML('view') + '</div>' + infoHTML();
  if (G.chosen.length) h += '<div class="card"><div class="label" style="margin-bottom:6px">' + u('fin.mejoras') + '</div><div style="font-size:14px;line-height:1.5">' + G.chosen.join(' · ') + '</div></div>';
  h = delante + (cr ? cr + mapa + '<details class="datos"><summary class="btn ghost">' + u('cronica.datos') + '</summary><div>' + h + '</div></details>' : h + mapa);
  return h + '<button class="btn" data-go="menu">' + u('fin.volver') + '</button>';
}

let obraVista = null;   // la obra elegida en el dibujo anterior
export function render() {
  const app = document.getElementById('app');
  let h = '';
  if (UI.screen === 'menu' || (!G && UI.screen !== 'setup' && UI.screen !== 'aspecto')) h = menuHTML();
  else if (UI.screen === 'setup') h = setupHTML();
  else if (UI.screen === 'aspecto') h = aspectoHTML();
  else if (G.phase === 'end') h = endHTML();
  else h = partidaHTML();
  h += confirmaHTML();
  const fija = UI.screen === 'game' && !!G && G.phase !== 'end';
  // El panel se rehace en cada clic: se guarda y se recupera su scroll si sigue siendo el mismo.
  const scroll = {};
  if (app.querySelectorAll) app.querySelectorAll('[data-scroll]').forEach(el => { scroll[el.dataset.scroll] = el.scrollTop; });
  if (app.classList) app.classList.toggle('en-shell', fija);
  if (document.body) document.body.classList.toggle('juego', fija);
  app.innerHTML = h;
  if (app.querySelectorAll) app.querySelectorAll('[data-scroll]').forEach(el => { if (scroll[el.dataset.scroll] != null) el.scrollTop = scroll[el.dataset.scroll]; });
  // v22: al elegir una obra, o al volver de ella, su tarjeta queda a la vista
  const sel = fija ? G.sel : null;
  if (sel !== obraVista && app.querySelector) { const el = app.querySelector('.act.sel,.act.ultima'); if (el) el.scrollIntoView({block: 'nearest'}); }
  obraVista = sel;
}
