// Jugadores automáticos y bucle de partida sin pantalla. Los usan los tests y tools/simular.mjs.
//   ingenuo: reparte a la gente al azar y no construye nunca ni elige con criterio.
//   listo:   usa el mapa de riesgo, protege según la previsión, aprovecha las ventajas y la acción
//            propia de su alcalde (salvo opc.generico), produce lo que falta y vigila la ladera y la moral.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BUILD } from '../data/casillas.js';
import { TEMPORADA } from '../data/balance.js';
import { mulberry32 } from '../js/azar.js';
import { cargarTextos } from '../js/i18n.js';
import { G, T, obsOk, granjasReforzadasOk, freeWorkers, blancosTormenta, tratoActivo } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { ACTIONS, planObra, doAction } from '../js/acciones.js';
import { changeJob, endTurn } from '../js/turnos.js';
import { toResult, choosePerk, chooseEvent, finish } from '../js/temporada.js';
import { ofrecerRegalo, elegirRegalo, responderTrato } from '../js/tratos.js';
import { riskMap, riskFor, pasaAgua } from '../js/riesgo.js';
import { TOWNS } from '../data/pueblos.js';
import { cheb, nb4 } from '../js/util.js';
import { RUINAS, SOLAR, REFUGIO, familias, plazasLibres, costeRefugio, costeEntradaRefugio } from '../js/casas.js';
import { PERKS } from '../js/mejoras.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function cargarTextosDeDisco() {
  cargarTextos(JSON.parse(fs.readFileSync(path.join(RAIZ, 'i18n', 'es.json'), 'utf8')));
}

const TRABAJOS = ['talar', 'cantera', 'granja', 'recaudar'];

// ---------- el ingenuo ----------
export function ingenuo(seed) {
  const R = mulberry32(seed * 31 + 7);
  return {
    preparar() {
      let guard = 0;
      while (freeWorkers().length && guard++ < 50) changeJob(TRABAJOS[Math.floor(R() * 4)], 1);
    },
    mejora: (ofertas) => ofertas[Math.floor(R() * ofertas.length)],
    evento: (ev) => Math.floor(R() * ev.opts.filter(o => !o.ok || o.ok()).length),
    regalo: (rs) => Math.floor(R() * rs.length),
    trato: () => R() < 0.5
  };
}

// ---------- el listo ----------
// T-20: las mejoras se valoran según cómo va la partida (antes, una lista fija con las bombas primero,
// que casi no hacen nada por el tope del 90 %, y Romería y Ayuda últimas, así que no salían nunca).
const MEJORAS_ORDEN = ['muros', 'bomberos', 'voluntarios', 'obras', 'reforestar', 'carpinteros', 'radar', 'silos', 'fiesta', 'ayuda', 'bomba', 'escuelaCanteros', 'cocina', 'herreria'];
// T-19: lo que vale de por sí cada mejora propia de un alcalde (sin contar el camino).
const agua = () => { const p = TOWNS[G.town].pool; return (p.riada || 0) + (p.temporal || 0) > 0; };
const VALOR_PROPIA = {
  escalonado: () => TOWNS[G.town].pool.riada ? 5 : 1, canteriaMayor: () => 5, mantenimiento: () => 5,
  contrafuerteDoble: () => 5, hormigon: () => 4, taller: () => 5,
  nuevosCampos: () => 5, feria: () => 5, granjasModelo: () => 5,
  huerta: () => 4, refugioAmpliado: () => 5, panParaTodos: () => 4,
  redEstaciones: () => 3, mapaFino: () => TOWNS[G.town].pool.tormenta ? 5 : 1, obraUrgente: () => 5,
  alertaTemprana: () => 5, planEmergencia: () => 5, ventanaCalma: () => 3,
  seguro: () => 4, constructora: () => 5, viviendas: () => 5,
  prestamo: () => G.res.dinero < 40 && G.idx < 5 ? 8 : 3, mercadoFijo: () => 4, mecenazgo: () => 5,
  segundoRefugio: () => 5, casasTapiadas: () => 6, agradecidos: () => 5,
  hospitalCampana: () => 6, cuidados: () => 5, voluntaria: () => 5
};
const VALOR_MAESTRA = 12;   // la maestra de un camino completo, siempre la primera
// Valor de una mejora para el bot. opc.camino: el camino que sigue (sus mejoras valen mucho más y las del
// otro camino, poco); sin camino, el listo se queda con el camino donde ya tiene más mejoras. El genérico
// no juega a su alcalde: las propias le valen lo mismo todas.
function valorOferta(p, opc) {
  if (!p.alc) return valorMejora(p.id);
  if (opc.generico) return 3;
  if (p.maestra) return VALOR_MAESTRA + 6;
  const base = VALOR_PROPIA[p.id] ? VALOR_PROPIA[p.id]() : 3;
  if (opc.camino) return p.camino === opc.camino ? base + 6 : 1;
  const tengo = (c) => PERKS.filter(q => q.alc === G.alc && q.camino === c && G.perks[q.id]).length;
  const otro = PERKS.find(q => q.alc === G.alc && q.camino !== p.camino).camino;
  return base + 2 * (tengo(p.camino) - tengo(otro));
}
function valorMejora(id) {
  const r = G.res, pool = TOWNS[G.town].pool;
  switch (id) {
    case 'escuelaCanteros': return 4;
    case 'cocina': return 3;
    case 'herreria': return pool.tormenta ? 4 : 1;
    case 'fiesta': return r.moral < 45 ? 10 : (r.moral < 60 ? 6 : 1);
    case 'ayuda': return r.dinero < 30 ? 9 : (r.dinero < 55 ? 6 : 1);
    case 'obras': return 3 * G.tiles.filter(x => x.dmg || x.t === RUINAS).length;
    case 'reforestar': return r.riesgo >= 40 ? 7 : (r.riesgo >= 28 ? 5 : 2);
    case 'bomberos': return pool.incendio >= 2 ? 6 : 3;
    case 'muros': return 5;
    case 'voluntarios': return 5;
    case 'carpinteros': return 4;
    case 'silos': return r.comida < 15 ? 6 : 0;
    case 'radar': return 2;
    case 'bomba': return agua() ? 4 : 0;
    default: return 0;
  }
}
// Cada evento elige una opción por su posición en la lista COMPLETA (ev.opts); el bot la traduce a su
// posición entre las que se pueden elegir. Antes, en el mercado, al quitarse «piedra» por falta de
// dinero, «comprar comida» pasaba a ser «vender madera».
const EVENTO_ELIGE = {
  constructor: () => 1, fiestas: () => G.res.moral < 60 ? 0 : 1, refugiados: () => G.res.comida >= 14 ? 0 : 1,
  // (T-19: la 3 es la verbena del mercado fijo y la 4, no comprar nada)
  mercado: () => (G.res.comida < 12 && G.res.dinero >= 20 ? 1 : (G.res.piedra < 4 && G.res.dinero >= 45 ? 0 : (G.res.moral < (G.perks.mercadoFijo ? 80 : 50) && G.res.dinero >= 45 ? 3 : 4))),
  bosqueviejo: () => 1, periodista: () => G.res.moral < 50 ? 1 : 0,
  hospital: () => 0, miedo: () => 0, montaneros: () => 0, subvencion: () => 0, refugioLleno: () => 0
};

// Columnas de nevero cuyo alud llegaría hoy a un edificio (sin muro ni bosque que lo pare), y bosques
// que hacen de escudo de un alud que acabaría en un edificio (talarlos o quemarlos abre paso).
function columnasAlud() {
  const cols = {}; G.NIEVE.forEach(i => { const c = i % 7; if (cols[c] === undefined || i < cols[c]) cols[c] = i; });
  const peligro = [], escudos = new Set();
  Object.values(cols).forEach(s => {
    let escudo = null;
    for (let j = s; j < 56; j += 7) {
      const x = T(j);
      if (x.muro) return;
      if (x.t === 'S') continue;
      if (x.t === 'B' && escudo == null) { escudo = j; continue; }
      if (BUILD.has(x.t)) { if (escudo == null) peligro.push(s); else escudos.add(escudo); return; }
    }
  });
  return {peligro, escudos};
}

// opc: olvido, sinEvacuar, sinRefugio, sinObservatorio, impaciente, generico (no usa habilidad exclusiva ni adapta estilo al alcalde).
export function listo(seed, opc = {}) {
  const R = mulberry32(seed * 17 + 3);
  const libres = () => freeWorkers().length;
  const propio = (alc) => !opc.generico && G.alc === alc;

  const puedePagar = (acc, i) => {
    if (!ACTIONS[acc] || !ACTIONS[acc].valid(T(i), i)) return false;
    const plan = planObra(acc, i);
    if (!plan.completo) return false;
    for (const r in plan.coste) if (G.res[r] < plan.coste[r]) return false;
    return true;
  };
  const construir = (acc, i) => {
    if (!puedePagar(acc, i)) return false;
    if (opc.olvido && R() < opc.olvido) return false;
    G.sel = acc; const ok = doAction(i); G.sel = null; return ok;
  };

  const pct = (k) => (G.fc.real.includes(k) ? G.fc.pReal : 0) + (G.fc.decoy.includes(k) ? 100 - G.fc.pReal : 0);
  const ultimo = () => G.turn >= G.maxTurns;
  const hay = (k) => pct(k) > 0 && (opc.impaciente || ultimo() || pct(k) >= (opc.umbral || 70));
  const puede = (k) => propio('meteorologa') ? pct(k) >= 35 : pct(k) > 0;
  const vieneLuego = (k) => propio('meteorologa') && !!G.schedule[G.idx + 1] && (G.schedule[G.idx + 1].types.includes(k) || G.schedule[G.idx + 1].decoy.includes(k));

  function proteger() {
    const juntoAgua = (i) => nb4(i).some(j => T(j).t === 'R' || T(j).t === 'M');

    // 0. Meteoróloga: confirma el desastre al 100 % con un sondeo (0 personas) antes de gastar materiales en señuelos.
    // (T-19: con la ventana de calma, si lo que parece venir es doble y lo siguiente no, cambia el orden)
    if (propio('meteorologa') && G.perks.ventanaCalma && G.turn === 1) {
      const fav = G.fc.acierta ? G.fc.real : G.fc.decoy, sig = G.schedule[G.idx + 1];
      if (fav.length === 2 && sig && sig.types.length === 1) construir('ventanaCalma', G.tiles.findIndex(x => x.t === 'A'));
    }
    if (propio('meteorologa') && !G.sondeoHecho && (G.turn === (G.perks.obraUrgente ? 1 : Math.min(2, G.maxTurns)) || ultimo()) && G.res.dinero >= (G.perks.redEstaciones ? 0 : (obsOk() ? 12 : 22))) {
      const sede = G.tiles.findIndex(x => x.t === 'O') >= 0 ? G.tiles.findIndex(x => x.t === 'O') : G.tiles.findIndex(x => x.t === 'A');
      if (sede >= 0) construir('sondeo', sede);
    }

    const heat = riskMap();
    // v16: con un trato en marcha, la casa (o el ayuntamiento) que hay que salvar va la primera
    const tr = tratoActivo();
    if (tr && tr.casa != null && heat[tr.casa] > 0.02) heat[tr.casa] = Math.min(1, heat[tr.casa] * 2 + 0.2);
    const edif = G.tiles.map((x, i) => i).filter(i => BUILD.has(T(i).t)).sort((a, b) => heat[b] - heat[a]);

    // 1. Reparar lo dañado: el tesorero subcontrata cuando falta madera o escasean las manos.
    const prioridad = (i) => (T(i).t === 'C' ? 10 * familias(T(i)) : 5) + heat[i];
    [...edif].sort((a, b) => prioridad(b) - prioridad(a)).forEach(i => {
      if (!T(i).dmg || (opc.sinReparar && T(i).t === 'C')) return;
      if (propio('tesorero') && G.res.dinero >= 35 && (!puedePagar('reparar', i) || G.res.madera < 4 || libres() <= 3)) {
        if (construir('subcontrata', i)) return;
      }
      if (!construir('reparar', i) && propio('tesorero')) construir('subcontrata', i);
    });

    // 1b. Ruinas y solares: terraplén junto al agua; lejos, reparar ruinas o reconstruir solar si espera familia.
    G.tiles.forEach((x, i) => {
      if (x.t !== RUINAS && x.t !== SOLAR) return;
      if (juntoAgua(i) && (opc.terraplenSiempre || !opc.gente)) {
        if (propio('tesorero') && G.res.dinero >= 38 && (!puedePagar('terraplen', i) || G.res.madera < 4 || libres() <= 3)) {
          if (construir('subcontrataTerraplen', i)) return;
        }
        if (x.t === RUINAS && construir('terraplen', i)) return;
        if (x.t === SOLAR && construir('terraplenSolar', i)) return;
        if (propio('tesorero') && construir('subcontrataTerraplen', i)) return;
        if (pasaAgua(i).some(j => BUILD.has(T(j).t)) && (hay('riada') || hay('temporal'))) construir('sacos', i);
      } else if (!opc.sinReparar && x.acogidaEn != null) {
        if (propio('tesorero') && G.res.dinero >= 50 && (G.res.madera < 5 || libres() <= 3)) {
          if (construir('subcontrata', i)) return;
        }
        if (x.t === RUINAS && !construir('repararRuinas', i) && propio('tesorero')) construir('subcontrata', i);
        if (x.t === SOLAR && !construir('reconstruir', i) && propio('tesorero')) construir('subcontrata', i);
      }
    });

    // 2. El refugio.
    const quiereRefugio = !G.tiles.some(x => x.t === REFUGIO) || (G.perks.segundoRefugio && G.tiles.filter(x => x.t === REFUGIO).length < 2 && G.res.madera >= 6);
    if (!opc.sinRefugio && quiereRefugio && G.res.madera >= (G.alc === 'enfermera' ? 3 : 4) && G.res.piedra >= (G.alc === 'enfermera' ? 1 : 2) && libres() >= 2) {
      const prados = G.tiles.map((x, i) => i).filter(i => T(i).t === 'P' && !juntoAgua(i));
      const todos = prados.length ? prados : G.tiles.map((x, i) => i).filter(i => T(i).t === 'P');
      if (todos.length) construir('refugio', todos[Math.floor(R() * todos.length)]);
    }

    // 2a. v18: piedra con el dinero que sobra, y el aljibe donde hay sequías.
    if (!opc.sinEncargo) for (let k = 0; k < 3 && G.res.piedra < (G.res.dinero > 150 ? 8 : (propio('ingeniera') ? 5 : 4)) && G.res.dinero >= ACTIONS.encargo.cost().dinero + (opc.reservaDinero ?? (G.alc === 'tesorero' ? 90 : 60)); k++) if (!construir('encargo', G.tiles.findIndex(x => x.t === 'A'))) break;
    if (!opc.sinAljibe && (TOWNS[G.town].pool.sequia || 0) >= 1 && G.idx >= 1 && G.idx < 7 && G.res.piedra >= 3 && G.res.madera >= 3 && libres() >= 2) {
      const p = G.tiles.map((x, i) => i).filter(i => T(i).t === 'P' && !juntoAgua(i) && !G.SLIDE.includes(i) && !G.NIEVE.some(s => s % 7 === i % 7));
      if (p.length) construir('aljibe', p[0]);
    }

    // 2a-bis. v19: con el mercado fijo, una verbena por preparación si hay dinero y la moral no va sobrada.
    if (G.perks.mercadoFijo && G.res.moral < 88 && G.res.dinero >= 60) construir('verbena', G.tiles.findIndex(x => x.t === 'A'));

    // 2b. Observatorio (con previsión honesta compensa construirlo pronto para reducir sorpresas).
    if (!opc.sinObservatorio && G.res.madera >= 2 && libres() >= 2) {
      // en un prado seguro: lejos del agua, fuera de la ladera y del camino de los aludes
      const prados = G.tiles.map((x, i) => i).filter(i => T(i).t === 'P');
      const seguro = (i) => !juntoAgua(i) && !G.SLIDE.includes(i) && !G.NIEVE.some(s => s % 7 === i % 7);
      const lista = prados.some(seguro) ? prados.filter(seguro) : prados;
      if (lista.length) construir('observatorio', lista[Math.floor(R() * lista.length)]);
    }

    // 2c. Gestión del refugio en el último turno.
    if (!opc.sinEvacuar && (opc.impaciente || ultimo())) {
      // (T-19: si las familias del refugio dan moral, se evacúa más y se quedan dentro)
      const piezaRefugio = (propio('enfermera') && G.perks.agradecidos) || (propio('agricultor') && G.perks.huerta);
      const umbral = opc.gente || piezaRefugio || (tr && tr.id === 'salvo') ? 0.06 : 0.12;
      const topeComida = propio('agricultor') ? 5 : (piezaRefugio ? 5 : 3);
      G.tiles.forEach((x, i) => { if (x.evac && (heat[i] < umbral || costeRefugio(x) > topeComida)) construir('volverCasa', i); });
      edif.filter(i => T(i).t === 'C' && familias(T(i)) > 0 && !T(i).evac && heat[i] >= umbral)
        .sort((a, b) => familias(T(b)) * heat[b] - familias(T(a)) * heat[a])
        .forEach(i => {
          const reserva = propio('agricultor') ? 3 : 6;
          if (G.res.comida < costeEntradaRefugio(T(i)) + reserva) return;
          // La enfermera evacúa rápido (dinero en vez de una persona) si la caja lo permite.
          if (propio('enfermera') && G.res.dinero >= 24 && (libres() < 1 || plazasLibres() < familias(T(i)))) {
            if (construir('evacuacionRapida', i)) return;
          }
          construir('evacuar', i);
        });
    }

    const peligrosos = edif.filter(i => heat[i] >= 0.12).slice(0, 8);

    // 3. Proteger según lo que viene (obras permanentes y sacos primero).
    // Los sacos, sólo donde el peligro es de agua (antes, también si el riesgo era de rayos o fuego).
    if ((hay('riada') || hay('temporal')) && !opc.sinDiques) {
      const tiposAgua = [...new Set([...G.fc.real, ...G.fc.decoy])].filter(k => k === 'riada' || k === 'temporal');
      const agua = riskFor(tiposAgua, G.fc.I);
      peligrosos.filter(i => agua[i] >= 0.12).forEach(i => { if (G.res.dinero >= (propio('tesorero') ? 5 : 8)) construir('sacos', i); });
    }
    // (T-19: con mantenimiento y obras escalonadas, los diques son la pieza del camino: se hacen aunque no venga agua)
    const piezaDique = propio('ingeniera') && G.perks.escalonado && G.perks.mantenimiento;
    const maxDiques = piezaDique ? 4 : (opc.muros || propio('ingeniera') ? 3 : 2);
    if ((puede('riada') || puede('temporal') || piezaDique) && !opc.sinDiques) {
      for (let k = 0; k < maxDiques; k++) {
        const agua = G.tiles.map((x, i) => i).filter(i => (T(i).t === 'R' || T(i).t === 'M') && !T(i).dique);
        if (!agua.length) break;
        const puntua = (i) => [i - 7, i + 7, i - 1, i + 1].reduce((s, j) => s + (heat[j] || 0), 0);
        const mejor = agua.sort((a, b) => puntua(b) - puntua(a))[0];
        if (puntua(mejor) > (piezaDique ? 0.03 : (opc.muros ? 0.1 : 0.25)) && construir('dique', mejor)) continue;
        break;
      }
    }
    if (puede('incendio') || (vieneLuego('incendio') && libres() >= 2)) {
      const escudos = columnasAlud().escudos;   // no cortar los bosques que paran aludes
      const bosques = G.tiles.map((x, i) => i).filter(i => T(i).t === 'B' && !escudos.has(i));
      const cerca = (i) => edif.some(e => cheb(e, i) === 1);
      bosques.filter(cerca).slice(0, 2).forEach(i => construir('cortafuegos', i));
    }
    if (puede('tormenta') || (vieneLuego('tormenta') && libres() >= 2 && G.res.madera >= 4)) {
      for (let k = 0; k < 3; k++) {
        const cubierto = (i) => G.tiles.some((u, j) => u.rayo && cheb(i, j) <= 1);
        // (T-19: con el mapa fino, sólo los edificios que alcanzará la tormenta)
        const blancos = propio('meteorologa') && G.perks.mapaFino ? new Set(blancosTormenta(G.fc.I)) : null;
        const sin = edif.filter(i => !cubierto(i) && (!blancos || blancos.has(i)));
        if (!sin.length) break;
        const cubre = (i) => sin.filter(j => cheb(i, j) <= 1).length;
        const mejor = edif.filter(i => !T(i).rayo).sort((a, b) => cubre(b) - cubre(a))[0];
        if (!mejor || !construir('pararrayos', mejor)) break;
      }
    }
    if (puede('alud') || (opc.muros && G.NIEVE.length) || (vieneLuego('alud') && libres() >= 3)) {
      const cols = columnasAlud().peligro;   // sólo columnas cuyo alud llegaría a un edificio
      if (cols.length) construir('muro', cols[Math.floor(R() * cols.length)]);
    }

    // 3a. Muros en la ladera: cada uno baja 15 el riesgo de deslizamiento (antes no los hacía nunca).
    // (T-19: con el mantenimiento o la gran presa, el muro de ladera es la pieza: se hace antes)
    const piezaMuro = propio('ingeniera') && (G.perks.mantenimiento || G.perks.granPresa);
    if (!opc.sinMuroLadera && G.SLIDE.some(i => BUILD.has(T(i).t)) && G.res.riesgo >= (piezaMuro ? 8 : (opc.umbralLadera || 25)) && libres() >= 2) {
      const laderas = G.LADERA.filter(i => !T(i).muro);
      if (laderas.length) construir('muro', laderas[0]);
    }

    // 3b. Agricultor: después de cubrir defensas urgentes, refuerza sus granjas (da +comida, +moral y protege de sequía/plaga/fuego).
    // (T-19: con nuevos campos, convierte prados seguros en granjas, y refuerza sin piedra)
    if (propio('agricultor') && G.perks.nuevosCampos && G.res.madera >= 6 && libres() >= 2) {
      const p = G.tiles.map((x, i) => i).filter(i => T(i).t === 'P' && heat[i] < 0.05 && !nb4(i).some(j => T(j).t === 'R' || T(j).t === 'M'));
      if (p.length) construir('campo', p[0]);
    }
    if (propio('agricultor') && (G.res.piedra >= 2 || G.perks.nuevosCampos) && G.res.dinero >= 24 && libres() >= 1) {
      G.tiles.forEach((x, i) => { if (x.t === 'G' && !x.dmg && !x.reforzada && (G.res.piedra >= 1 || G.perks.nuevosCampos) && G.res.dinero >= 18) construir('granjaReforzada', i); });
    }

    // 3c. Ingeniera: tras asegurar obras permanentes, blinda con contrafuerte edificios muy expuestos o casas llenas.
    // (T-19: con el taller o el contrafuerte doble, blinda más: el contrafuerte sale más a cuenta)
    const blinda = G.perks.taller || G.perks.contrafuerteDoble;
    if (propio('ingeniera') && G.res.piedra >= 2 && G.res.madera >= (G.perks.taller ? 0 : 5) && libres() >= 1) {
      const candidatos = edif.filter(i => !T(i).contra && (heat[i] >= (blinda ? 0.2 : 0.32) || (familias(T(i)) >= 2 && heat[i] >= (blinda ? 0.1 : 0.18))))
        .sort((a, b) => (familias(T(b)) * 0.25 + heat[b]) - (familias(T(a)) * 0.25 + heat[a]));
      if (candidatos.length) construir('contrafuerte', candidatos[0]);
    }

    // 3d. Enfermera: cuando ya no quedan manos libres tras las obras y sobran recursos, evacúa rápido con dinero.
    if (propio('enfermera') && !opc.sinEvacuar && ultimo() && G.res.dinero >= 24) {
      edif.filter(i => T(i).t === 'C' && familias(T(i)) > 0 && !T(i).evac && heat[i] >= 0.12)
        .forEach(i => {
          if (G.res.comida >= costeEntradaRefugio(T(i)) + 5) construir('evacuacionRapida', i);
        });
    }
  }

  function producir() {
    const mas = (job, n) => { for (let k = 0; k < n && libres() > 0; k++) changeJob(job, 1); };
    const necesita = Math.ceil(G.res.pop / 6);
    const granjas = G.tiles.some(x => x.t === 'G' && !x.dmg);
    const refG = granjasReforzadasOk();
    if (granjas && G.res.comida < necesita * 2 + 3) mas('granja', refG ? 2 : 3);
    if (G.res.madera < 8 && G.res.riesgo < 40) mas('talar', 1);
    if (G.res.piedra < (propio('ingeniera') ? 6 : 5) && G.res.riesgo < 35) mas('cantera', 1);
    const moralRecaudar = G.alc === 'tesorero' ? 62 : 60;
    const metaDinero = propio('tesorero') ? 68 : (propio('meteorologa') || propio('enfermera') ? 55 : 50);
    if (G.res.dinero < metaDinero && G.res.moral > moralRecaudar) mas('recaudar', 1);
    if (granjas && G.res.comida < 30) mas('granja', refG ? 1 : 2);
    while (libres() > 0) {
      const antes = libres();
      if (granjas && G.res.comida < 40) mas('granja', 1);
      else if (G.res.riesgo < 30 && G.tiles.some(x => x.t === 'B' || x.t === 'Q')) mas('talar', 1);
      else if (G.res.moral > (G.alc === 'tesorero' ? 82 : 80)) mas('recaudar', 1);
      if (libres() === antes) break;
    }
  }

  return {
    preparar() {
      for (const j of TRABAJOS) while (G.alloc[j].length) changeJob(j, -1);
      proteger(); producir();
    },
    mejora(ofertas) {
      return [...ofertas].sort((a, b) => (valorOferta(b, opc) - valorOferta(a, opc)) || (MEJORAS_ORDEN.indexOf(a.id) - MEJORAS_ORDEN.indexOf(b.id)))[0];
    },
    evento(ev) {
      const validas = ev.opts.filter(o => !o.ok || o.ok());
      const f = EVENTO_ELIGE[G.lastEvent];
      const k = validas.indexOf(ev.opts[f ? f() : 0]);
      return k >= 0 ? k : validas.length - 1;
    },
    // v16: el regalo que más falta hace (madera y piedra pesan al principio) y tratos con criterio
    regalo(rs) {
      const val = {adelanto: 7, almacen: 6, madera: 5, piedra: 5, observatorio: 4, cuadrilla: 4, persona: 3.5, dinero: G.town === 'errekalde' ? 5.5 : 3, animo: 1};
      return rs.map((r, k) => [val[r.id], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0][1];
    },
    trato() {
      if (opc.tratos === 'siempre') return true;
      if (opc.tratos === 'nunca') return false;
      return G.res.pop >= 36 && G.res.moral >= 35 && G.tiles.filter(x => x.dmg).length <= 1;
    }
  };
}

// ---------- el listo sin usar la habilidad ni el estilo propio del alcalde (referencia genérica) ----------
export const generico = (seed) => listo(seed, {generico: true});
// ---------- T-19: el listo siguiendo un camino de su alcalde ----------
export const camino = (c) => (seed) => listo(seed, {camino: c});
export const CAMINOS = {ingeniera: ['rio', 'blindado'], agricultor: ['despensa', 'refugio'], meteorologa: ['golpe', 'tiempo'],
  tesorero: ['caer', 'paz'], enfermera: ['fuera', 'pie']};

// ---------- el medio: un jugador que se despista ----------
// (v18: construye el observatorio, que ya sólo cuesta 2 de madera; antes no lo hacía)
export const medio = (seed) => listo(seed, {olvido: 0.35, sinEvacuar: true, sinRefugio: true, impaciente: true, generico: true});

// ---------- tres estrategias puras (21-11): ¿hay varios caminos para ganar? ----------
export const muros = (seed) => listo(seed, {sinEvacuar: true, sinRefugio: true, muros: true, generico: true});
export const gente = (seed) => listo(seed, {sinDiques: true, gente: true, generico: true});
export const sacrificio = (seed) => listo(seed, {sinReparar: true, terraplenSiempre: true, sinRefugio: true, sinEvacuar: true, generico: true});

// ---------- bucle de una partida sin pantalla ----------
export function jugar(opts, bot) {
  newGame(opts);
  if (!opts.sinRegalo) ofrecerRegalo();
  let guard = 0, moralMin = G.res.moral;
  while (G.phase !== 'end' && guard++ < 600) {
    moralMin = Math.min(moralMin, G.res.moral);
    if (G.phase === 'regalo') elegirRegalo(bot.regalo(G.regalos));
    else if (G.phase === 'trato') responderTrato(bot.trato(G.tratoOferta));
    else if (G.phase === 'forecast') { G.phase = 'prep'; G.msg = ''; }
    else if (G.phase === 'prep') { bot.preparar(); endTurn(); }
    else if (G.phase === 'impact') toResult();
    else if (G.phase === 'result') {
      if (G.lost || G.idx === TEMPORADA - 1) finish();
      else choosePerk(bot.mejora(G.result.offers).id);
    }
    else if (G.phase === 'event') chooseEvent(bot.evento(G.event));
    else throw new Error('Fase inesperada: ' + G.phase);
  }
  if (G.phase !== 'end') throw new Error('La partida no ha terminado');
  moralMin = Math.min(moralMin, G.res.moral);
  return {ganada: !G.lost, desastre: G.lost ? G.idx + 1 : TEMPORADA, puntos: G.final, town: G.town, alc: G.alc,
    vecinos: G.res.pop, moralMin, tratos: G.stats.tratos || [], raras: G.tratos.filter(x => G.perks[x.premio]).map(x => x.premio), regalo: G.regalo, medalla: G.medalla || null};
}

const cuantil = (a, q) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(q * b.length))] : 0; };

export function simular(botFn, {town, alc = 'ingeniera', n = 200, semilla0 = 1}) {
  let ganadas = 0, suma = 0; const vec = [], mor = [], med = {bronce:0, plata:0, oro:0};
  for (let s = 0; s < n; s++) {
    const r = jugar({town, alc, semilla: semilla0 + s}, botFn(semilla0 + s));
    if (r.ganada) ganadas++;
    suma += r.desastre; vec.push(r.vecinos); mor.push(r.moralMin);
    if (r.medalla) med[r.medalla]++;
  }
  const pctMed = (k) => ganadas ? 100 * med[k] / ganadas : 0;
  return {pct: 100 * ganadas / n, medio: suma / n, vecP10: cuantil(vec, 0.1), vecMed: cuantil(vec, 0.5), moralMed: cuantil(mor, 0.5),
    oro: pctMed('oro'), plata: pctMed('plata') + pctMed('oro')};
}
