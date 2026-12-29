// Producción y paso de turnos de la preparación. Sin pantalla.
import { clamp } from './util.js';
import { AGRICULTOR_GRANJA_BONUS, GRANJA_REFORZADA_COMIDA, LADERA_TALAR, LADERA_CANTERA, LADERA_CANTERO,
  TESORERO_RECAUDAR_BONUS, TESORERO_MORAL_RECAUDAR, TESORERO_MORAL_COMERCIANTE, PAZ_SOCIAL_RECAUDAR } from '../data/balance.js';
import { G, W, granjasOk, granjasReforzadasOk, freeWorkers, cleanAlloc, hasType, tiene, topeLadera } from './estado.js';
import { TURNOS_PREPARACION, MODELO_FACTOR, TALAR_BOSQUE, TALAR_QUEMADO } from '../data/balance.js';

// T-19, granjas modelo (agricultor): la granja reforzada rinde el doble (comida aquí, moral tras comer).
export const comidaReforzada = () => GRANJA_REFORZADA_COMIDA * (tiene('granjasModelo') ? MODELO_FACTOR : 1);

// T-19, cantería mayor (ingeniera) y, desde la v18, la escuela de canteros: picar piedra desgasta la mitad.
const subeCantera = (w) => { const v = w.of === 'cantero' ? LADERA_CANTERO : LADERA_CANTERA; return tiene('canteriaMayor') || tiene('escuelaCanteros') ? Math.ceil(v / 2) : v; };
import { rankJob } from './acciones.js';
import { startImpact } from './desastres.js';
import { afinarPrevision } from './partida.js';
import { anotarTurno, cerrarPeticiones, ganas, ganasDinero } from './vecinos.js';
import { t } from './i18n.js';

// Lo que producirá este turno el reparto actual.
export function production() {
  const r = {madera:0, piedra:0, comida:0, dinero:0, moral:0, riesgo:0};
  // v12: el agricultor ya no saca 1 de madera menos (con el pararrayos que se gasta le hundía); desde la v13 su defecto es la previsión
  const baseTalar = maderaTalar();
  if (puedeTrabajar('talar')) G.alloc.talar.forEach(id => { const w = W(id); r.madera += Math.max(0, baseTalar + (w.of==='lenador'?2:0) + (G.perks.carpinteros?1:0) + ganas(w)); r.riesgo += LADERA_TALAR; });
  G.alloc.cantera.forEach(id => { const w = W(id); r.piedra += Math.max(0, 1 + (w.of==='cantero'?1:0) + ganas(w)); r.riesgo += subeCantera(w); });
  const g = granjasOk(), base = g >= 2 ? 2 : g, ref = granjasReforzadasOk();
  G.alloc.granja.forEach(id => {
    const w = W(id);
    let v = base > 0 ? base + (w.of==='agricultor'?2:0) + (G.alc==='agricultor'?AGRICULTOR_GRANJA_BONUS:0) + ref * comidaReforzada() : 0;
    if (G.dryFarm && !ref) v = Math.floor(v / 2);
    r.comida += v > 0 ? Math.max(0, v + ganas(w)) : 0;
  });
  G.alloc.recaudar.forEach(id => {
    const w = W(id);
    r.dinero += 15 + (w.of==='comerciante'?10:0) + (G.alc==='tesorero'?TESORERO_RECAUDAR_BONUS:0) + ganasDinero(w);
    r.moral -= moralRecaudar(w.of);
  });
  return r;
}

// Moral que quita cada persona que recauda, según su oficio (la enseña también la tarjeta de Producir).
export const moralRecaudar = (of) => (G.alc === 'tesorero' ? (of === 'comerciante' ? TESORERO_MORAL_COMERCIANTE : TESORERO_MORAL_RECAUDAR) : (of === 'comerciante' ? 1 : 2))
  * (tiene('pazSocial') ? PAZ_SOCIAL_RECAUDAR : 1);

// ¿Se puede trabajar en esto? Talar necesita algún bosque en pie (DB-03: antes se talaba sin bosques) o, desde
// la v18, uno quemado, del que sale menos.
export const maderaTalar = () => hasType('B') ? TALAR_BOSQUE : (hasType('Q') ? TALAR_QUEMADO : 0);
export const puedeTrabajar = (job) => job !== 'talar' || maderaTalar() > 0;

// Añade (d > 0) o quita (d < 0) a una persona de un trabajo, eligiendo a la más adecuada.
export function changeJob(job, d) {
  if (d > 0 && !puedeTrabajar(job)) return;
  if (d > 0) {
    const f = freeWorkers().sort((x, y) => rankJob(x, job) - rankJob(y, job));
    if (f.length) G.alloc[job].push(f[0].id);
  } else if (G.alloc[job].length) {
    const ids = G.alloc[job].slice().sort((a, b) => rankJob(W(b), job) - rankJob(W(a), job));
    G.alloc[job] = G.alloc[job].filter(id => id !== ids[0]);
  }
}

// v20: qué turno empieza y cuántos quedan. En el primero sólo se avisa si hay menos de los normales, y por qué.
export function porQueMenosTurnos() {
  const m = G.turnosMenos || [];
  if (!m.length || G.maxTurns >= TURNOS_PREPARACION) return '';
  return t('msg.turnosMenos', {n: G.maxTurns, s: G.maxTurns === 1 ? '' : 's', motivos: m.map(k => t('msg.motivoTurno.' + k)).join(t('ui.y'))});
}
export function avisoTurno() {
  if (G.turn === 1) return porQueMenosTurnos();
  return t(G.turn < G.maxTurns ? 'msg.turno' : 'msg.turnoUltimo', {n: G.turn, total: G.maxTurns});
}

// Termina el turno: cobra la producción. Tras el último turno llega el desastre.
export function endTurn() {
  anotarTurno();
  const p = production(), r = G.res;
  r.madera += p.madera; r.piedra += p.piedra; r.comida += p.comida; r.dinero += p.dinero;
  r.moral = clamp(r.moral + p.moral, 0, 100); r.riesgo = clamp(r.riesgo + p.riesgo, 0, topeLadera());
  if (G.alloc.granja.some(id => W(id).of === 'agricultor')) G.lastAgri = true;
  const got = [];
  if (p.madera) got.push(t('msg.produccion.madera', {n: p.madera})); if (p.piedra) got.push(t('msg.produccion.piedra', {n: p.piedra}));
  if (p.comida) got.push(t('msg.produccion.comida', {n: p.comida})); if (p.dinero) got.push(t('msg.produccion.dinero', {n: p.dinero}));
  G.msg = got.length ? t('msg.produccion.total', {lista: got.join(', ')}) : '';
  // (v18: la obra urgente alarga el descuento del sondeo a toda la preparación)
  G.busy = []; G.sel = null; G.turn++; G.obraUrgente = tiene('obraUrgente') && G.sondeoHecho;
  cleanAlloc();
  if (G.turn > G.maxTurns) { cerrarPeticiones(); startImpact(); }
  else { afinarPrevision(); G.msg = avisoTurno() + (G.msg ? ' ' + G.msg : ''); }
}
