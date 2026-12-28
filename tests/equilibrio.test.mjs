// El equilibrio: los bots juegan cientos de partidas y los resultados deben quedarse dentro de los
// objetivos de T-12 (DS-DESIGN §4), con un margen. Si cambias un número del juego (sobre todo la moral)
// y este test falla, hay que volver a mirar el equilibrio con `npm run simular`.
//
// v12 (T-21, 21-12): con el bot arreglado y las palancas del paquete A, el listo vuelve a los objetivos.
// Iñigo acepta que quien se despista gane menos que antes (casi nunca en Altuzarra, que pide jugar atento)
// y que la plata salga más (el oro sigue siendo un premio).
//
// v13 (T-19 fase 1, 21-12): con las mejoras propias (2 propias + 1 común tras cada desastre) el juego queda
// más duro, en la franja que pedía T-19: el listo entre 45 y 60 % (DS-T19, «Que sea duro»). Con los jefes
// (fase 2) el último desastre es el del pueblo; Arrieta y Errekalde suben de peligro (4,6 y 3,8) para que la
// dificultad siga el orden de desbloqueo en la media de los cinco alcaldes.
// v16 (22-12): el regalo inicial y los tratos suben la media del listo unos 4 puntos (62 · 55 · 52 · 48 %), sin
// tocar el peligro; se deja así hasta que Iñigo lo juegue. Villarrío, el primer pueblo, sube su objetivo.
// v18 (28-12): con los puntos 4 a 8 de la auditoría, el peligro de cada pueblo se reajusta para quedarse donde
// estaba (64 · 57 · 55 · 50 % de media). Quien se despista gana más que antes porque construye el observatorio, que
// ahora sólo cuesta 2 de madera (DS-DESIGN §6.17).
// v19 (28-12): con los tres jefes fáciles reforzados el juego queda algo más duro (63 · 54 · 52 · 50 %), aceptado por
// Iñigo. Al acabar más tocado, la plata sale algo menos (de 57 a 53 % de las victorias): baja su objetivo.
// Uso: npm test   (o node --test tests/equilibrio.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarTextosDeDisco, ingenuo, medio, listo, generico, simular } from './bots.mjs';

cargarTextosDeDisco();
const N = 300;
const MARGEN = 6;
const cache = new Map();
const medir = (nombre, bot, town, alc = 'ingeniera') => {
  const k = nombre + town + alc;
  if (!cache.has(k)) cache.set(k, simular(bot, {town, alc, n: N}));
  return cache.get(k);
};

// T-12 §B.8: dificultad progresiva en el orden de desbloqueo (% de temporadas ganadas).
const OBJETIVO = {
  villarrio: {listo: [58, 75], medio: [20, 35], ingenuo: [0, 5]},
  arrieta:   {listo: [52, 67], medio: [10, 25], ingenuo: [0, 0]},
  altuzarra: {listo: [45, 60], medio: [10, 25], ingenuo: [0, 0]},
  errekalde: {listo: [40, 55], medio: [15, 30], ingenuo: [0, 0]}
};
const BOTS = {listo, medio, ingenuo};

for (const [town, obj] of Object.entries(OBJETIVO)) {
  test(`${town}: cada bot gana lo que le toca`, () => {
    for (const [nombre, [lo, hi]] of Object.entries(obj)) {
      const pct = medir(nombre, BOTS[nombre], town).pct;
      assert.ok(pct >= lo - MARGEN && pct <= hi + MARGEN, `${town} ${nombre}: ${pct.toFixed(0)} % (objetivo ${lo}-${hi}, margen ${MARGEN})`);
    }
  });
}

// (v13: con la media de los cinco alcaldes; cada alcalde tiene sus pueblos buenos y malos)
const ALCS = ['ingeniera', 'agricultor', 'meteorologa', 'tesorero', 'enfermera'];
const mediaPueblo = (town) => ALCS.reduce((s, a) => s + medir('listo', listo, town, a).pct, 0) / ALCS.length;
test('la dificultad sube en el orden de desbloqueo', () => {
  const orden = Object.keys(OBJETIVO);
  for (let i = 1; i < orden.length; i++) {
    const antes = mediaPueblo(orden[i - 1]), ahora = mediaPueblo(orden[i]);
    assert.ok(ahora < antes, `${orden[i]} (${ahora.toFixed(0)} %) debería ser más difícil que ${orden[i - 1]} (${antes.toFixed(0)} %)`);
  }
});

test('pensar siempre sale a cuenta: el listo gana mucho más que el medio, y el medio más que el ingenuo', () => {
  for (const town of Object.keys(OBJETIVO)) {
    const a = medir('ingenuo', ingenuo, town).pct, m = medir('medio', medio, town).pct, b = medir('listo', listo, town).pct;
    assert.ok(b - m >= 20, `${town}: medio ${m.toFixed(0)} % frente a listo ${b.toFixed(0)} %`);
    // en Altuzarra el despistado casi nunca gana (v12, aceptado): sólo se pide que no gane menos que el ingenuo
    assert.ok(m - a >= (town === 'altuzarra' ? 0 : 5), `${town}: ingenuo ${a.toFixed(0)} % frente a medio ${m.toFixed(0)} %`);
  }
});

test('medallas: ganar bien cuesta (plata o más en ~55-75 % de las victorias del listo, oro en ~20-35 %)', () => {
  const towns = Object.keys(OBJETIVO);
  const plata = towns.reduce((s, k) => s + medir('listo', listo, k).plata, 0) / towns.length;
  const oro = towns.reduce((s, k) => s + medir('listo', listo, k).oro, 0) / towns.length;
  assert.ok(plata >= 55 - MARGEN && plata <= 75 + MARGEN, `plata o más: ${plata.toFixed(0)} %`);
  assert.ok(oro >= 20 - MARGEN && oro <= 35 + MARGEN, `oro: ${oro.toFixed(0)} %`);
});

test('ningún alcalde está roto', () => {
  const alcs = ['ingeniera', 'agricultor', 'meteorologa', 'tesorero', 'enfermera'];
  for (const alc of alcs) {
    const a = medir('ingenuo', ingenuo, 'villarrio', alc).pct, b = medir('listo', listo, 'villarrio', alc).pct;
    assert.ok(a <= 15, `${alc} ingenuo en Villarrío: ${a.toFixed(0)} % (demasiado fácil)`);
    assert.ok(b >= 40, `${alc} listo en Villarrío: ${b.toFixed(0)} % (demasiado difícil)`);   // v13: antes 65
  }
});

// v19: pendiente. La ingeniera es la mejor en los cuatro (en la v18 pasaba por los pelos): le falta su pueblo malo.
// Iñigo lo deja para una tanda propia, después de jugar (T-27).
test('ningún alcalde es el mejor en todos los pueblos', {todo: 'T-27: a la ingeniera le falta su pueblo malo'}, () => {
  const towns = Object.keys(OBJETIVO);
  const ganadores = new Set(towns.map(t => [...ALCS].sort((x, y) => medir('listo', listo, t, y).pct - medir('listo', listo, t, x).pct)[0]));
  assert.ok(ganadores.size >= 2, 'un solo alcalde es el mejor en los cuatro pueblos');
});

// v13: el genérico coge una común si es buena y una propia si no, sin apostar por un camino.
test('cada alcalde rinde al menos como lo genérico jugando a su manera', () => {
  const towns = Object.keys(OBJETIVO);
  for (const alc of ['ingeniera', 'agricultor', 'meteorologa', 'tesorero', 'enfermera']) {
    const mediaPropio = towns.reduce((s, t) => s + medir('listo', listo, t, alc).pct, 0) / towns.length;
    const mediaGen = towns.reduce((s, t) => s + medir('generico', generico, t, alc).pct, 0) / towns.length;
    assert.ok(mediaPropio >= mediaGen - 1, `${alc}: su estilo (${mediaPropio.toFixed(1)} %) debería rendir al menos como lo genérico (${mediaGen.toFixed(1)} %)`);
  }
});

// T-19: seguir la estrategia de tu alcalde (sus caminos) tiene que notarse: de media, al menos 7 puntos más
// que jugar genérico (v13 con jefes: 4,5-11,5 según el alcalde).
test('jugar a tu manera gana claramente a lo genérico (media de los cinco alcaldes)', () => {
  const towns = Object.keys(OBJETIVO);
  const dif = ALCS.map(alc => towns.reduce((s, t) => s + medir('listo', listo, t, alc).pct - medir('generico', generico, t, alc).pct, 0) / towns.length);
  const media = dif.reduce((a, b) => a + b, 0) / dif.length;
  assert.ok(media >= 7, `a su manera gana de media ${media.toFixed(1)} puntos al genérico (${dif.map(d => d.toFixed(1)).join(' · ')})`);
});
