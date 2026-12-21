// Medición completa para comparar versiones (T-20): % de victorias del listo con cada alcalde y con un
// alcalde neutro (sin pasiva, sin acción propia y sin defecto), del medio y del genérico, y las
// derrotas en los dos primeros desastres. Mismas semillas para todo.
// Uso: node tools/medir.mjs [partidas] [json]      (por defecto 1000; con «json» saca también los datos)
import { cargarTextosDeDisco, listo, medio, generico, jugar } from '../tests/bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';

cargarTextosDeDisco();
const n = +(process.argv[2] || 1000);
const json = process.argv[3] === 'json';
const ALCS = ['neutro', ...ALCALDES.map(a => a.id)];
const out = {n, listo: {}, generico: {}, medio: {}, tempranas: {}};

function tanda(bot, town, alc) {
  let g = 0, d12 = 0;
  for (let s = 1; s <= n; s++) {
    const r = jugar({town, alc, semilla: s}, bot(s));
    if (r.ganada) g++; else if (r.desastre <= 2) d12++;
  }
  return {pct: 100 * g / n, d12};
}

const f = (v) => v.toFixed(1).padStart(5);
console.log(`\n% de victorias (${n} partidas por casilla). Entre paréntesis, diferencia con el neutro.`);
console.log('pueblo      ' + ALCS.map(a => a.padEnd(15)).join(''));
for (const town of Object.keys(TOWNS)) {
  out.listo[town] = {}; out.generico[town] = {};
  const fila = ALCS.map(a => {
    const r = tanda(listo, town, a);
    out.listo[town][a] = r.pct;
    if (a === 'ingeniera') out.tempranas[town] = r.d12;
    const dif = a === 'neutro' ? '' : ` (${(r.pct - out.listo[town].neutro >= 0 ? '+' : '') + (r.pct - out.listo[town].neutro).toFixed(0)})`;
    return (f(r.pct) + dif).padEnd(15);
  });
  console.log(town.padEnd(12) + fila.join(''));
}
console.log('\nGenérico (conserva pasivas, sin acción propia) y medio, con la ingeniera; derrotas del listo (ingeniera) en D1-D2:');
for (const town of Object.keys(TOWNS)) {
  const gen = tanda(generico, town, 'ingeniera').pct, med = tanda(medio, town, 'ingeniera').pct;
  out.generico[town].ingeniera = gen; out.medio[town] = med;
  console.log(town.padEnd(12) + `genérico ${f(gen)}   medio ${f(med)}   derrotas D1-D2 ${out.tempranas[town]}`);
}
if (json) console.log('\nJSON ' + JSON.stringify(out));
