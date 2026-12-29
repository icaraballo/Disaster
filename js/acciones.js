// Acciones de construcción: coste, dónde valen y qué hacen. Se elige la acción y se toca una casilla.
import { BUILD } from '../data/casillas.js';
import { OFICIOS } from '../data/gente.js';
import { INGENIERA_REPARAR_EXTRA, INGENIERA_RUINAS_EXTRA, CONTRAFUERTE_COSTE,
  ENFERMERA_MURO_EXTRA, ENFERMERA_RAYO_EXTRA, ENFERMERA_REFUGIO_COSTE, EVAC_RAPIDA_DINERO,
  GRANJA_REFORZADA_COSTE, METEOROLOGA_OBRA_EXTRA, SONDEO_DINERO, SONDEO_DINERO_OBS,
  TESORERO_SACOS_DINERO, TESORERO_RAYO_DINERO, SUBCONTRATA_COSTE, PLAN_DESDE, MURO_LADERA, ESCALONADO_LADERA, VIVIENDAS_VECINOS, FONDO_GRATIS, HORMIGON_PIEDRA, TEMPORADA, PAN_COMIDA, CONSTRUCTORA_DESCUENTO, CAMPO_COSTE,
  OBSERVATORIO_COSTE, ALJIBE_COSTE, ENCARGO_PIEDRA, ENCARGO_DINERO, ENCARGO_SUBE, EVAC_RAPIDA_EXTRA, VERBENA_PREP } from '../data/balance.js';
import { clamp, nb4 } from './util.js';
import { G, T, hasType, obsOk, freeWorkers, tiene, topeLadera, tratoActivo } from './estado.js';
import { RUINAS, SOLAR, REFUGIO, familias, repararRuinas, reconstruir, terraplen, plazasLibres, refugioOk, costeEntradaRefugio, evacuarCasa, volverACasa } from './casas.js';
import { permutarDesastre } from './partida.js';
import { t } from './i18n.js';

export const RECURSOS = ['dinero', 'madera', 'piedra', 'comida'];

// Coste mínimo de entrada al refugio entre las casas evacuables actuales (para la tarjeta general sin casilla).
function minCosteEvacuar() {
  const cs = G.tiles.filter(x => x.t === 'C' && familias(x) > 0 && !x.evac && plazasLibres() >= familias(x)).map(costeEntradaRefugio);
  return cs.length ? Math.min(...cs) : costeEntradaRefugio(null);
}

// T-19: la constructora amiga del tesorero rebaja la subcontrata un 30 %.
const conConstructora = (d) => tiene('constructora') ? Math.round(d * (1 - CONSTRUCTORA_DESCUENTO)) : d;
// Coste en dinero de la subcontrata del tesorero según el estado de la casilla (o el menor disponible en el mapa).
// (T-19, fondo de reconstrucción: la primera subcontrata de cada preparación es gratis)
const fondo = () => tiene('fondo') && (G.fondoUsado || 0) < FONDO_GRATIS;
function costeSubcontrata(x) { return fondo() ? 0 : conConstructora(costeSubcontrataBase(x)); }
function costeSubcontrataBase(x) {
  if (x) {
    if (x.dmg) return SUBCONTRATA_COSTE.reparar;
    if (x.t === RUINAS) return SUBCONTRATA_COSTE.ruinas;
    if (x.t === SOLAR) return SUBCONTRATA_COSTE.solar;
  }
  if (G.tiles.some(u => u.dmg)) return SUBCONTRATA_COSTE.reparar;
  if (G.tiles.some(u => u.t === RUINAS)) return SUBCONTRATA_COSTE.ruinas;
  if (G.tiles.some(u => u.t === SOLAR)) return SUBCONTRATA_COSTE.solar;
  return SUBCONTRATA_COSTE.reparar;
}

// Personas que hacen falta (T-19: algunas mejoras la dejan en 0 según la partida).
export const cuadDe = (a, x) => typeof a.cuad === 'function' ? a.cuad(x) : a.cuad;
// T-19 (agricultor): con pan para todos, evacuar no gasta persona (+2 comida); con la huerta, el refugio no cuesta comida.
const evacSinPersona = () => G.alc === 'agricultor' && tiene('panParaTodos');
const evacComida = (x) => G.alc === 'agricultor' && tiene('huerta') ? 0 : (x ? costeEntradaRefugio(x) : minCosteEvacuar()) + (G.alc === 'agricultor' && tiene('panParaTodos') ? PAN_COMIDA : 0);
// T-19: cantería mayor (ingeniera): diques, escolleras y muros cuestan 1 piedra menos, sin bajar de 1.
const canteriaMayor = (p) => tiene('canteriaMayor') ? Math.max(1, p - 1) : p;
// T-19: hormigón armado (ingeniera): el contrafuerte cuesta 1 piedra menos (sin bajar de 1).
const piedraContrafuerte = () => Math.max(1, CONTRAFUERTE_COSTE.piedra - (tiene('hormigon') ? HORMIGON_PIEDRA : 0));
const extraMuroPiedra = () => (G.alc === 'enfermera' ? ENFERMERA_MURO_EXTRA : 0) + (G.alc === 'meteorologa' ? METEOROLOGA_OBRA_EXTRA : 0) - (G.alc === 'ingeniera' ? 1 : 0);

// cuad = personas que hacen falta; cost(casilla) = materiales; valid(casilla, i) = dónde se puede; apply(casilla, i) = efecto.
export const ACTIONS = {
  dique:{cuad:1, cost:()=>({piedra: G.cheapDique ? 1 : canteriaMayor(Math.max(1, 3 + extraMuroPiedra() - (G.perks.muros ? 1 : 0)))}), valid:(x)=>(x.t==='R'||x.t==='M') && !x.dique,
    apply:(x)=>{ x.dique=true; x.cheap=G.cheapDique; }},
  sacos:{cuad:1, cost:()=>({dinero: G.alc === 'tesorero' ? TESORERO_SACOS_DINERO : 8}), valid:(x)=>(BUILD.has(x.t) || x.t===RUINAS || x.t===SOLAR) && !x.sacos,
    apply:(x)=>{ x.sacos=true; }},
  cortafuegos:{cuad:1, cost:()=>({}), valid:(x)=>x.t==='B',
    apply:(x)=>{ x.t='X'; G.res.madera+=2; G.res.riesgo=clamp(G.res.riesgo+5,0,topeLadera()); }},
  pararrayos:{cuad:1, cost:()=>({madera:2, dinero: G.alc === 'tesorero' ? TESORERO_RAYO_DINERO : (15 + (G.alc === 'enfermera' ? ENFERMERA_RAYO_EXTRA : 0))}), valid:(x)=>BUILD.has(x.t) && !x.rayo,
    apply:(x)=>{ x.rayo=true; x.cargas=0; }},
  muro:{cuad:2, cost:()=>({piedra: canteriaMayor(Math.max(0, 2 + extraMuroPiedra())), madera:2}), valid:(x)=>(x.t==='L'||x.t==='S') && !x.muro,
    // (T-19: con el escalonado de la ingeniera, el muro de ladera baja el doble)
    apply:(x)=>{ x.muro=true; if (x.t==='L') G.res.riesgo=clamp(G.res.riesgo-(tiene('escalonado') ? ESCALONADO_LADERA : MURO_LADERA),0,95); }},
  // evacuar (DB-01): 1 comida por familia al entrar (mitad con agricultor); se queda hasta que vuelva
  evacuar:{cuad:()=>evacSinPersona() ? 0 : 1, cost:(x)=>({comida: evacComida(x)}), valid:(x)=>x.t==='C' && familias(x) > 0 && !x.evac && plazasLibres() >= familias(x), casa:true,
    apply:(x, i)=>evacuarCasa(i)},
  volverCasa:{cuad:0, cost:()=>({}), valid:(x)=>x.t==='C' && !!x.evac, casa:true,
    apply:(x, i)=>volverACasa(i)},
  // (T-19: con el segundo refugio de la enfermera, cada refugio cuesta la mitad)
  refugio:{cuad:2, cost:()=>(G.alc === 'enfermera' ? (tiene('segundoRefugio') ? {madera: Math.ceil(ENFERMERA_REFUGIO_COSTE.madera / 2), piedra: Math.ceil(ENFERMERA_REFUGIO_COSTE.piedra / 2)} : {...ENFERMERA_REFUGIO_COSTE}) : {madera: 4 + (G.alc === 'meteorologa' ? METEOROLOGA_OBRA_EXTRA : 0), piedra:2}), valid:(x)=>x.t==='P' && (!hasType(REFUGIO) || (tiene('segundoRefugio') && G.tiles.filter(u => u.t === REFUGIO).length < 2)),
    apply:(x)=>{ x.t=REFUGIO; }},
  reparar:{cuad:1, cost:()=>({madera: 2 + (G.alc === 'ingeniera' ? INGENIERA_REPARAR_EXTRA : 0)}), valid:(x)=>x.dmg,
    apply:(x)=>{ x.dmg=false; }},
  // T-12: la escalera de la casa.
  repararRuinas:{cuad:2, cost:()=>({madera: 4 + (G.alc === 'ingeniera' ? INGENIERA_RUINAS_EXTRA : 0)}), valid:(x)=>x.t===RUINAS, casa:true,
    apply:(x, i)=>repararRuinas(i)},
  reconstruir:{cuad:2, cost:()=>({madera:4, piedra:2}), valid:(x)=>x.t===SOLAR, casa:true,
    apply:(x, i)=>reconstruir(i)},
  terraplen:{cuad:2, cost:()=>({madera:2}), valid:(x, i)=>x.t===RUINAS && junto_agua(i), casa:true,
    apply:(x, i)=>terraplen(i)},
  terraplenSolar:{cuad:2, cost:()=>({piedra:2, madera:2}), valid:(x, i)=>x.t===SOLAR && junto_agua(i), casa:true,
    apply:(x, i)=>terraplen(i)},
  observatorio:{cuad:1, cost:()=>({...OBSERVATORIO_COSTE}), valid:(x)=>x.t==='P' && !hasType('O'),
    apply:(x)=>{ x.t='O'; }},
  aljibe:{cuad:1, cost:()=>({...ALJIBE_COSTE}), valid:(x)=>x.t==='P' && !hasType('W'),
    apply:(x)=>{ x.t='W'; }},
  // v18: encargar piedra a la comarca con el dinero que sobra. Cada encargo de la misma preparación cuesta más.
  encargo:{cuad:0, cost:()=>({dinero: Math.round((ENCARGO_DINERO + ENCARGO_SUBE * (G.encargos || 0)) * (tiene('mercadoFijo') ? 0.5 : 1))}), valid:(x)=>x.t==='A' && !x.dmg,
    apply:()=>{ G.encargos = (G.encargos || 0) + 1; G.res.piedra += ENCARGO_PIEDRA; }},
  // Acciones y obras exclusivas de cada alcalde:
  // T-19: con el taller no lleva madera; con el contrafuerte doble aguanta 2 golpes (x.contra = golpes que le quedan).
  contrafuerte:{cuad:1, alc:'ingeniera', cost:()=>({piedra: piedraContrafuerte(), madera: tiene('taller') ? 0 : CONTRAFUERTE_COSTE.madera}), valid:(x)=>G.alc==='ingeniera' && BUILD.has(x.t) && !x.contra,
    apply:(x)=>{ x.contra = tiene('contrafuerteDoble') ? 2 : 1; }},
  evacuacionRapida:{cuad:0, alc:'enfermera', casa:true, cost:(x)=>({comida: x ? costeEntradaRefugio(x) : minCosteEvacuar(), dinero: EVAC_RAPIDA_DINERO}),
    // (v18: caben EVAC_RAPIDA_EXTRA familias más de las plazas, en camas de campaña)
    valid:(x)=>G.alc==='enfermera' && x.t==='C' && familias(x) > 0 && !x.evac && refugioOk() && plazasLibres() + EVAC_RAPIDA_EXTRA >= familias(x),
    apply:(x, i)=>{ evacuarCasa(i); G.workers.forEach(w => { if (w.home === i && !w.gone) w.inj = 0; }); }},
  // (T-19: con las raíces profundas no lleva piedra)
  // (T-19: con nuevos campos no lleva piedra)
  granjaReforzada:{cuad:1, alc:'agricultor', cost:()=>({...GRANJA_REFORZADA_COSTE, ...(tiene('nuevosCampos') ? {piedra: 0} : {})}), valid:(x)=>G.alc==='agricultor' && x.t==='G' && !x.dmg && !x.reforzada,
    apply:(x)=>{ x.reforzada=true; }},
  // T-19, nuevos campos (agricultor): convertir un prado en granja (más granjas que reforzar)
  campo:{cuad:2, alc:'agricultor', cost:()=>({...CAMPO_COSTE}), valid:(x)=>G.alc==='agricultor' && tiene('nuevosCampos') && x.t==='P',
    apply:(x)=>{ x.t='G'; x.dmg=false; x.reforzada=false; }},
  // (T-19: con la red de estaciones, el sondeo no cuesta dinero)
  sondeo:{cuad:0, alc:'meteorologa', cost:()=>({dinero: tiene('redEstaciones') ? 0 : (obsOk() ? SONDEO_DINERO_OBS : SONDEO_DINERO)}),
    valid:(x)=>G.alc==='meteorologa' && (x.t==='O' || x.t==='A') && !G.sondeoHecho && !!G.fc,   // (v18: también con el jefe, que ya es seguro: por el descuento)
    apply:()=>{
      G.sondeoHecho = true;
      // v18: saber lo que viene sirve para prepararlo: las obras de este turno, a mitad de coste (con la
      // mejora Obra urgente, las de toda la preparación)
      G.obraUrgente = true;
      G.fc.pFav = 100; G.fc.acierta = true; G.fc.pReal = 100;
      if (G.fc.hist.length) G.fc.hist[G.fc.hist.length - 1] = 100;
      if (G.fc.histFav && G.fc.histFav.length) G.fc.histFav[G.fc.histFav.length - 1] = 100;
    }},
  subcontrata:{cuad:0, alc:'tesorero', casa:true, cost:(x)=>({dinero: costeSubcontrata(x)}),
    valid:(x)=>G.alc==='tesorero' && (x.dmg || x.t===RUINAS || x.t===SOLAR),
    // T-19: viviendas de protección: cada casa que arregla la subcontrata trae +2 vecinos
    apply:(x, i)=>{ if (fondo()) G.fondoUsado = (G.fondoUsado || 0) + 1; const casa = x.t === 'C' || x.t === RUINAS || x.t === SOLAR; if (x.dmg) x.dmg=false; else if (x.t===RUINAS) repararRuinas(i); else if (x.t===SOLAR) reconstruir(i); if (casa && tiene('viviendas')) G.res.pop += VIVIENDAS_VECINOS; }},
  subcontrataTerraplen:{cuad:0, alc:'tesorero', casa:true, cost:()=>({dinero: fondo() ? 0 : conConstructora(SUBCONTRATA_COSTE.terraplen)}),
    valid:(x, i)=>G.alc==='tesorero' && (x.t===RUINAS || x.t===SOLAR) && junto_agua(i),
    apply:(x, i)=>{ if (fondo()) G.fondoUsado = (G.fondoUsado || 0) + 1; terraplen(i); }},
  // v19, mercado fijo (tesorero): una verbena por preparación, desde el ayuntamiento: dinero por moral
  verbena:{cuad:0, alc:'tesorero', cost:()=>({dinero: VERBENA_PREP.dinero}),
    valid:(x)=>G.alc==='tesorero' && x.t==='A' && !x.dmg && tiene('mercadoFijo') && !G.verbenaHecha,
    apply:()=>{ G.verbenaHecha = true; G.res.moral = clamp(G.res.moral + VERBENA_PREP.moral, 0, 100); }},
  // T-19: ventana de calma (meteoróloga): una vez por temporada, el desastre que viene y el siguiente
  // cambian de orden (nunca el último). Se hace desde el ayuntamiento.
  ventanaCalma:{cuad:0, alc:'meteorologa', cost:()=>({}),
    valid:(x)=>G.alc==='meteorologa' && x.t==='A' && tiene('ventanaCalma') && (G.calmaUsada || 0) < 2 && G.idx + 1 < TEMPORADA - 1 && G.turn === 1 && !tratoActivo(),   // (v16: con un trato en marcha, no)
    apply:()=>{ G.calmaUsada = (G.calmaUsada || 0) + 1; permutarDesastre(); }}
};

// El terraplén sólo se puede hacer junto al río o al mar.
function junto_agua(i) { return i != null && nb4(i).some(j => T(j).t === 'R' || T(j).t === 'M'); }

// Nombre corto de lo que se construye en una casilla (el dique en el mar es una escollera).
export const construccion = (k, casilla) => k === 'dique' && casilla && casilla.t === 'M' ? 'escollera' : (k === 'terraplenSolar' ? 'terraplen' : k);
export const nombreConstruccion = (id) => t('construcciones.' + id);

export function costLabel(a, x) {
  const c = a.cost(x);
  const parts = Object.keys(c).filter(k => c[k] > 0).map(k => c[k] + ' ' + t('recursos.' + k));
  const cuad = cuadDe(a, x);
  if (cuad) parts.push(cuad > 1 ? t('ui.variasPersonas', {n: cuad}) : t('ui.unaPersona', {n: cuad}));
  return parts.length ? parts.join(' · ') : t('ui.gratis');
}

const SIN_REBAJA = ['sondeo', 'encargo', 'verbena'];   // no son obras: nunca van a mitad de precio
const rankBuild = (w) => w.of === 'albanil' ? 0 : (['peon','bombero','medico'].includes(w.of) ? 1 : 2);
const rankSinAhorro = (w) => ['peon','bombero','medico'].includes(w.of) ? 0 : (w.of === 'albanil' ? 2 : 1);
const rankSondeo =(w) => ['peon','bombero','medico'].includes(w.of) ? 0 : (w.of === 'albanil' ? 2 : 1);
export function rankJob(w, job) {
  if (OFICIOS[w.of].job === job) return 0;
  if (['peon','bombero','medico'].includes(w.of)) return 1;
  if (w.of === 'albanil') return 2;
  return 3;
}

// Quién construye una obra y cuánto cuesta de verdad, sin tocar la partida (sin DOM y sin modificar G).
// Si se pasa `i`, evalúa el coste exacto sobre esa casilla (p. ej. evacuar una casa con 2 familias o subcontrata).
// DB-06: el albañil sólo va primero si ahorra algo: la obra usa madera o piedra y no se queda a 0 de
// materiales (suelo de 1; antes un dique podía salir gratis). Si no ahorra nada, va el último, para
// que quede libre para la obra siguiente.
export function planObra(clave, i) {
  const a = ACTIONS[clave];
  const coste = {...a.cost(i != null ? T(i) : null, i)};
  // T-19: obra urgente (tras el sondeo, ese turno) y plan de emergencia (del turno 3 en adelante, así cada
  // turno de más vale más): las obras cuestan la mitad de materiales y dinero.
  const mitad = !SIN_REBAJA.includes(clave) && (G.obraUrgente || (tiene('planEmergencia') && G.turn >= PLAN_DESDE)
    || (tiene('campana') && G.idx === TEMPORADA - 1));   // v16: la campana vieja, antes del jefe
  if (mitad) for (const k in coste) coste[k] = Math.floor(coste[k] / 2);
  const mats = ['piedra','madera'].filter(k => (coste[k] || 0) > 0).sort((p, q) => coste[q] - coste[p]);
  const ahorra = mats.length > 0 && mats.reduce((s, k) => s + coste[k], 0) >= 2;
  const rFn = clave === 'sondeo' ? rankSondeo : (ahorra ? rankBuild : rankSinAhorro);
  const fw = freeWorkers().sort((p, q) => rFn(p) - rFn(q));
  const cuad = cuadDe(a, i != null ? T(i) : null);
  const equipo = fw.slice(0, cuad);
  let albanil = null, material = null;
  const alb = equipo.find(w => w.of === 'albanil');
  if (alb && ahorra) { coste[mats[0]]--; albanil = alb; material = mats[0]; }
  return {equipo, coste, albanil, material, completo: equipo.length >= cuad};
}

// Texto del coste con el descuento ya aplicado (el mismo cálculo que la obra real).
export function costLabelObra(clave, i) {
  const a = ACTIONS[clave];
  const c = planObra(clave, i).coste, cuad = cuadDe(a, i != null ? T(i) : null);
  const parts = Object.keys(c).filter(k => c[k] > 0).map(k => c[k] + ' ' + t('recursos.' + k));
  if (cuad) parts.push(cuad > 1 ? t('ui.variasPersonas', {n: cuad}) : t('ui.unaPersona', {n: cuad}));
  return parts.length ? parts.join(' · ') : t('ui.gratis');
}

// Construye la acción elegida (G.sel) en la casilla i. Deja en G.msg lo que ha pasado.
// Devuelve true si se ha construido.
export function doAction(i) {
  const a = ACTIONS[G.sel]; const x = T(i);
  if (!a || !a.valid(x, i)) return false;
  const plan = planObra(G.sel, i);
  if (!plan.completo) { G.msg = t('msg.sinGente'); return false; }
  const crew = plan.equipo, c = plan.coste;
  const note = plan.albanil ? ' ' + t('msg.albanil', {nombre: plan.albanil.name, material: t('recursos.' + plan.material)}) : '';
  for (const k in c) if (G.res[k] < c[k]) { G.msg = t('msg.falta', {recurso: t('recursos.' + k), n: c[k]}); return false; }
  for (const k in c) G.res[k] -= c[k];
  crew.forEach(w => G.busy.push(w.id));
  const id = construccion(G.sel, x);
  a.apply(x, i);
  G.stats.builds[id] = (G.stats.builds[id] || 0) + 1;
  if (G.sel === 'sondeo') {
    const lista = G.fc.real.map(k => t('desastres.' + k + '.nombre')).join(' + ');
    G.msg = t('msg.sondeoHecho', {desastre: lista});
  } else {
    G.msg = crew.length ? t('msg.hecho', {obra: nombreConstruccion(id), quien: crew.map(w => w.name).join(t('ui.y'))}) + note : t('msg.hechoSolo', {obra: nombreConstruccion(id)});
  }
  G.sel = null;   // v20: una obra por elección; se vuelve al menú de obras con el aviso de lo hecho
  return true;
}
