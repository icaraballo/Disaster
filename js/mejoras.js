// Las mejoras (1 de 3 tras cada desastre) y los eventos del pueblo. Son reglas con efectos,
// así que viven en código; sus nombres y textos están en i18n/es.json («mejoras» y «eventos»).
import { clamp, ao } from './util.js';
import { pick, shuffle, RS } from './azar.js';
import { G, T, W, newWorker, ofName, aliveWorkers, tiene, topeLadera } from './estado.js';
import { RUINAS, repararRuinas, elegirAcogida, nombreCasa, familias, refugioOk, plazasLibres, costeEntradaRefugio, evacuarCasa, volverACasa, idxRefugio } from './casas.js';
import { VECINOS_FAMILIA_SE_VA, MORAL_REFUGIO_LLENO, OFERTA_PROPIAS, OFERTA_PESO_CAMINO, PRESTAMO_DINERO, VERBENA, VOLUNTARIOS_LADERA, SILOS_COMIDA, REPOBLAR_BOSQUES } from '../data/balance.js';
import { ALCALDES } from '../data/alcaldes.js';
import { riesgoHabitual } from './riesgo.js';
import { aytoIdx } from './estado.js';
import { t } from './i18n.js';

// «Fulano se une al pueblo»: el aviso de que ha llegado alguien.
export const seUne = (w) => t('msg.seUne', {nombre: w.name, oficio: ofName(w)});

// ok() dice si la mejora tiene sentido ahora (para no ofrecer lo que no sirve).
export const PERKS = [
  {id:'voluntarios', sw:'#4E7A4F', ok:()=>true, apply:()=>{ nuevo(); G.res.riesgo = Math.max(0, G.res.riesgo - VOLUNTARIOS_LADERA); }},
  // (v18: una vez; desde entonces el pueblo está siempre avisado)
  {id:'radar', sw:'#7A5A9E', ok:()=>!G.perks.radar, apply:()=>G.perks.radar++},
  {id:'bomba', sw:'#2A62A0', ok:()=>!G.perks.bomba, apply:()=>G.perks.bomba=true},
  {id:'bomberos', sw:'#C2531F', ok:()=>!G.perks.bomberos, apply:()=>G.perks.bomberos=true},
  {id:'carpinteros', sw:'#7A5A3A', ok:()=>!G.perks.carpinteros, apply:()=>G.perks.carpinteros=true},
  // (v18: a la ingeniera con la cantería mayor el dique ya le cuesta lo mínimo)
  {id:'muros', sw:'#8E8A84', ok:()=>!G.perks.muros && !(G.alc === 'ingeniera' && tiene('canteriaMayor')), apply:()=>G.perks.muros=true},
  {id:'ayuda', sw:'#D99A2B', ok:()=>true, apply:()=>G.res.dinero+=50},
  {id:'fiesta', sw:'#B5502E', ok:()=>G.res.moral<90, apply:()=>G.res.moral=clamp(G.res.moral+20,0,100)},
  {id:'silos', sw:'#C9B57E', ok:()=>!tiene('silos'), apply:()=>{ G.perks.silos = true; G.res.comida += SILOS_COMIDA; }},
  {id:'obras', sw:'#5E5A52', ok:()=>G.tiles.some(x=>x.dmg || x.t===RUINAS), apply:()=>G.tiles.forEach((x, i)=>{ x.dmg=false; if (x.t===RUINAS) repararRuinas(i); })},
  {id:'reforestar', sw:'#36673A', ok:()=>G.tiles.some(x=>x.t==='Q') || G.res.riesgo>=25, apply:()=>{ G.tiles.filter(x=>x.t==='Q').slice(0, REPOBLAR_BOSQUES).forEach(x=>{ x.t='B'; }); G.res.riesgo=clamp(G.res.riesgo-15,0,95); }},
  // T-19: comunes que combinan con varios alcaldes
  {id:'escuelaCanteros', sw:'#7E7A74', ok:()=>!tiene('escuelaCanteros'), apply:()=>{ G.perks.escuelaCanteros = true; nuevo('cantero'); }},
  {id:'cocina', sw:'#B98A3C', ok:()=>!tiene('cocina'), apply:()=>{ G.perks.cocina = true; }},
  {id:'herreria', sw:'#5A5450', ok:()=>!tiene('herreria'), apply:()=>{ G.perks.herreria = true; }},
  // T-19: las propias de cada alcalde, en dos caminos (alc, camino). Cada camino gira alrededor de una «pieza»:
  // una mejora da más piezas, otra da un premio por pieza y otra hace que cada pieza valga más.
  // Se ofrecen 2 propias y 1 común.
  ...propia('ingeniera', 'rio', ['canteriaMayor', 'mantenimiento', 'escalonado']),   // pieza: obra de piedra (muro o dique)
  ...propia('ingeniera', 'blindado', [['contrafuerteDoble', () => G.tiles.forEach(x => { if (x.contra) x.contra = 2; })], 'hormigon', 'taller']),
  ...propia('agricultor', 'despensa', ['nuevosCampos', 'feria', 'granjasModelo']),   // pieza: granja reforzada
  ...propia('agricultor', 'refugio', ['huerta', 'refugioAmpliado', 'panParaTodos']),
  ...propia('meteorologa', 'golpe', ['redEstaciones', 'mapaFino', 'obraUrgente']),
  ...propia('meteorologa', 'tiempo', ['alertaTemprana', 'planEmergencia', 'ventanaCalma']),   // pieza: turno de preparación
  ...propia('tesorero', 'caer', ['seguro', 'constructora', 'viviendas']),
  ...propia('tesorero', 'paz', [['prestamo', () => { G.res.dinero += PRESTAMO_DINERO; }], 'mecenazgo', 'mercadoFijo']),   // pieza: dinero guardado
  ...propia('enfermera', 'fuera', ['segundoRefugio', 'agradecidos', 'casasTapiadas']),   // pieza: familia en el refugio
  ...propia('enfermera', 'pie', [['voluntaria', () => nuevo('medico', 'f')], 'cuidados', 'hospitalCampana']),   // pieza: casa dañada atendida
  // Maestras: sólo se ofrecen al tener las 3 mejoras de su camino (y entonces, siempre).
  ...maestra('ingeniera', 'rio', 'granPresa'), ...maestra('ingeniera', 'blindado', 'blindajeTotal'),
  ...maestra('agricultor', 'despensa', 'abundancia'), ...maestra('agricultor', 'refugio', 'refugioComunal'),
  ...maestra('meteorologa', 'golpe', 'pronostico'), ...maestra('meteorologa', 'tiempo', 'largoPlazo'),
  ...maestra('tesorero', 'caer', 'fondo'), ...maestra('tesorero', 'paz', 'pazSocial'),
  ...maestra('enfermera', 'fuera', 'evacuacionTotal'), ...maestra('enfermera', 'pie', 'hospitalComarcal')
];

// ¿Tiene ya las 3 mejoras (no maestras) de ese camino?
export const caminoCompleto = (alc, camino) => PERKS.filter(p => p.alc === alc && p.camino === camino && !p.maestra).every(p => tiene(p.id));
function maestra(alc, camino, e) {
  const [p] = propia(alc, camino, [e]);
  return [{...p, maestra: true, ok: () => !tiene(p.id) && caminoCompleto(alc, camino)}];
}

// Mejoras propias de un alcalde: se apuntan en G.perks[id] (una vez cada una) y, si la tienen, hacen algo más al elegirlas.
function propia(alc, camino, lista) {
  const color = (ALCALDES.find(a => a.id === alc) || {}).color;
  return lista.map(e => {
    const [id, extra] = Array.isArray(e) ? e : [e, null];
    return {id, alc, camino, sw: color, ok: () => !tiene(id), apply: () => { G.perks[id] = true; if (extra) extra(); }};
  });
}
function nuevo(of, g) { G.msg = seUne(newWorker(of, false, g)); }

// Las 3 mejoras que se ofrecen tras un desastre: 2 de tu alcalde (si quedan) y el resto comunes.
// La maestra de un camino completo sale siempre; las de un camino ya empezado salen más (OFERTA_PESO_CAMINO),
// para que seguir un camino sea posible aunque la oferta sea al azar.
export function ofertaMejoras() {
  const disp = PERKS.filter(p => p.alc && p.alc === G.alc && p.ok());
  const empezado = (c) => PERKS.some(q => q.alc === G.alc && q.camino === c && !q.maestra && tiene(q.id));
  const propias = disp.filter(p => p.maestra), resto = disp.filter(p => !p.maestra);
  while (propias.length < OFERTA_PROPIAS && resto.length) {
    const pesos = resto.map(p => empezado(p.camino) ? OFERTA_PESO_CAMINO : 1), tot = pesos.reduce((a, b) => a + b, 0);
    let u = RS() * tot, k = 0;
    while (u >= pesos[k] && k < resto.length - 1) { u -= pesos[k]; k++; }
    propias.push(resto.splice(k, 1)[0]);
  }
  propias.length = Math.min(propias.length, OFERTA_PROPIAS);
  const comunes = shuffle(PERKS.filter(p => !p.alc && p.ok())).slice(0, 3 - propias.length);
  return shuffle(propias.concat(comunes));
}

const op = (ev, k, vars) => ({l: t('eventos.' + ev + '.' + k + '.l', vars), d: t('eventos.' + ev + '.' + k + '.d', vars)});
const cabecera = (ev, vars) => ({titulo: t('eventos.' + ev + '.titulo'), texto: t('eventos.' + ev + '.texto', vars)});

// cond() dice si el evento puede salir; mk() lo monta con sus opciones (l = título, d = qué hace, ok = si se puede elegir, a = efecto).
// La casa con más riesgo habitual que no está en el refugio, si el refugio está lleno y corre peligro
// (al menos un 25 %). null si no toca el evento.
function refugioLlenoPeticion() {
  if (!refugioOk() || plazasLibres() > 0) return null;
  const r = riesgoHabitual();
  const fuera = G.tiles.map((x, i) => x.t === 'C' && !x.evac && familias(x) > 0 && r[i] >= 0.25 ? i : -1).filter(i => i >= 0);
  return fuera.length ? fuera.sort((a, b) => r[b] - r[a] || a - b)[0] : null;
}

export const EVENTS = [
  {id:'constructor', cond:()=>true, mk:()=>({...cabecera('constructor'),
    opts:[{...op('constructor','aceptar'), a:()=>{G.cheapDique=true;}},{...op('constructor','no'), a:()=>{}}]})},
  {id:'fiestas', cond:()=>true, mk:()=>({...cabecera('fiestas', {pueblo: t('pueblos.' + G.town + '.nombre')}),
    opts:[{...op('fiestas','celebrar'), a:()=>{G.res.moral=clamp(G.res.moral+15,0,100); G.lostTurn=1;}},{...op('fiestas','no'), a:()=>{G.res.moral=clamp(G.res.moral-5,0,100);}}]})},
  // la familia que llega necesita una casa con sitio (vacía o con una sola familia)
  {id:'refugiados', cond:()=>G.res.comida>=6 && elegirAcogida(aytoIdx()) != null, mk:()=>{
    const casa = elegirAcogida(aytoIdx());
    return {...cabecera('refugiados'),
      opts:[{...op('refugiados','acoger', {n: VECINOS_FAMILIA_SE_VA, casa: nombreCasa(casa)}), a:()=>{
        G.res.pop+=VECINOS_FAMILIA_SE_VA; G.res.comida-=6;
        G.refugiados = (G.refugiados || 0) + 1; T(casa).huespedes.push(-G.refugiados);   // origen propio, fuera del mapa
        const w = newWorker(); w.home = casa; w.familia = -G.refugiados; G.msg = seUne(w); }},
        {...op('refugiados','no'), a:()=>{G.res.moral=clamp(G.res.moral-8,0,100);}}]}; }},
  // el refugio está lleno y una familia en peligro pide entrar: ¿a quién mandas a casa?
  {id:'refugioLleno', cond:()=>refugioLlenoPeticion() != null, mk:()=>{
    const p = refugioLlenoPeticion(), r = riesgoHabitual(), coste = costeEntradaRefugio(T(p));
    const pct = (i) => Math.round(r[i] * 100);
    const dentro = G.tiles.map((x, i) => x.evac ? i : -1).filter(i => i >= 0).sort((a, b) => r[a] - r[b]).slice(0, 3);
    return {...cabecera('refugioLleno', {casa: nombreCasa(p), riesgo: pct(p)}),
      opts: dentro.map(i => ({...op('refugioLleno', 'sacar', {casa: nombreCasa(i), riesgo: pct(i), comida: coste}),
          ok:()=>G.res.comida >= coste && familias(T(i)) + plazasLibres() >= familias(T(p)),
          a:()=>{ volverACasa(i); G.res.comida -= coste; evacuarCasa(p); }}))
        .concat([{...op('refugioLleno', 'no', {n: MORAL_REFUGIO_LLENO}), a:()=>{ G.res.moral = clamp(G.res.moral - MORAL_REFUGIO_LLENO, 0, 100); }}])}; }},
  {id:'mercado', cond:()=>true, mk:()=>({...cabecera('mercado'),
    opts:[{...op('mercado','piedra'), ok:()=>G.res.dinero>=25, a:()=>{G.res.dinero-=25; G.res.piedra+=4 + (tiene('mercadoFijo') ? 2 : 0);}},
          {...op('mercado','comida'), ok:()=>G.res.dinero>=20, a:()=>{G.res.dinero-=20; G.res.comida+=6;}},
          {...op('mercado','madera'), ok:()=>G.res.madera>=4, a:()=>{G.res.madera-=4; G.res.dinero+=30;}},
          // T-19: con el mercado fijo del tesorero, además se puede pagar una verbena
          {...op('mercado','verbena', {dinero: VERBENA.dinero, moral: VERBENA.moral}), ok:()=>tiene('mercadoFijo') && G.res.dinero>=VERBENA.dinero, a:()=>{G.res.dinero-=VERBENA.dinero; G.res.moral=clamp(G.res.moral+VERBENA.moral,0,100);}},
          {...op('mercado','nada'), a:()=>{}}]})},
  {id:'bosqueviejo', cond:()=>G.tiles.filter(x=>x.t==='B').length>=2, mk:()=>({...cabecera('bosqueviejo'),
    opts:[{...op('bosqueviejo','vender'), a:()=>{ const b = G.tiles.map((x,i)=>x.t==='B'?i:-1).filter(i=>i>=0); T(pick(b)).t='X'; G.res.dinero+=40; G.res.madera+=3; G.res.riesgo=clamp(G.res.riesgo+8,0,topeLadera());}},
          {...op('bosqueviejo','proteger'), a:()=>{G.res.moral=clamp(G.res.moral+5,0,100);}}]})},
  {id:'periodista', cond:()=>G.lastDmg>0, mk:()=>({...cabecera('periodista'),
    opts:[{...op('periodista','entrevista'), a:()=>{G.res.dinero+=35;}},{...op('periodista','no'), a:()=>{G.res.moral=clamp(G.res.moral+4,0,100);}}]})},
  {id:'hospital', cond:()=>G.workers.some(w=>w.inj && !w.gone), mk:(ctx = {})=>{
    const w = (ctx.wid && W(ctx.wid)) || pick(G.workers.filter(x=>x.inj && !x.gone));
    ctx.wid = w.id;
    const v = {nombre: w.name, oficio: ofName(w), a: ao(w)};
    return {...cabecera('hospital', v),
      opts:[{...op('hospital','llevar', v), ok:()=>G.res.dinero>=20, a:()=>{G.res.dinero-=20; w.inj=0;}},{...op('hospital','quedar', v), a:()=>{}}]}; }},
  {id:'miedo', cond:()=>aliveWorkers().length>=5 && aliveWorkers().some(x=>!x.inj), mk:(ctx = {})=>{
    const w = (ctx.wid && W(ctx.wid)) || pick(aliveWorkers().filter(x=>!x.inj));
    ctx.wid = w.id;
    const v = {nombre: w.name, oficio: ofName(w), a: ao(w)};
    return {...cabecera('miedo', v),
      opts:[{...op('miedo','convencer', v), ok:()=>G.res.dinero>=15, a:()=>{G.res.dinero-=15;}},{...op('miedo','irse', v), a:()=>{w.gone=true; G.res.comida+=3; G.res.pop-=1;}}]}; }},
  {id:'montaneros', cond:()=>G.res.comida>=3, mk:()=>({...cabecera('montaneros'),
    opts:[{...op('montaneros','aceptar'), a:()=>{G.res.comida-=3; newWorker('peon',true); newWorker('peon',true);}},{...op('montaneros','no'), a:()=>{}}]})},
  {id:'subvencion', cond:()=>true, mk:()=>({...cabecera('subvencion'),
    opts:[{...op('subvencion','pedir'), a:()=>{G.res.dinero+=50; G.paperwork=true;}},{...op('subvencion','no'), a:()=>{}}]})}
];
