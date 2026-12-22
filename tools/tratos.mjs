// v16: ¿están equilibrados el regalo inicial y los tratos? Con el listo y los cinco alcaldes, por pueblo:
// victorias sin regalo ni tratos, con regalo y aceptando tratos nunca, con criterio o siempre; cuántos tratos se
// aceptan y se cumplen, y qué pasa con cada regalo y cada mejora rara. Mismas semillas para todo.
// Uso: node tools/tratos.mjs [partidas]      (por defecto 100 por alcalde y casilla)
import { cargarTextosDeDisco, listo, jugar } from '../tests/bots.mjs';
import { TOWNS } from '../data/pueblos.js';
import { ALCALDES } from '../data/alcaldes.js';

cargarTextosDeDisco();
const n = +(process.argv[2] || 100);
const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
const porTipo = {}, porRegalo = {}, porRara = {};
console.log('pueblo      sin nada  sólo regalo  con criterio  siempre   tratos/temporada (siempre)');
for (const town of Object.keys(TOWNS)) {
  const g = {nada: 0, nunca: 0, criterio: 0, siempre: 0}; let nTratos = 0, tot = 0;
  for (const {id: alc} of ALCALDES) for (let s = 1; s <= n; s++) {
    tot++;
    if (jugar({town, alc, semilla: s, sinRegalo: true}, listo(s, {tratos: 'nunca'})).ganada) g.nada++;
    const nunca = jugar({town, alc, semilla: s}, listo(s, {tratos: 'nunca'}));
    if (nunca.ganada) g.nunca++;
    const q = porRegalo[nunca.regalo] ||= [0, 0]; q[0]++; if (nunca.ganada) q[1]++;
    const crit = jugar({town, alc, semilla: s}, listo(s));
    if (crit.ganada) g.criterio++;
    const r = jugar({town, alc, semilla: s}, listo(s, {tratos: 'siempre'}));
    if (r.ganada) g.siempre++;
    nTratos += r.tratos.length;
    r.tratos.forEach(x => { const p = porTipo[x.id] ||= [0, 0]; p[0]++; if (x.ok) p[1]++; });
    r.raras.forEach(x => { const p = porRara[x] ||= [0, 0, 0]; p[0]++; if (r.ganada) p[1]++; if (nunca.ganada) p[2]++; });
  }
  console.log(town.padEnd(12) + pct(g.nada, tot).padStart(5) + pct(g.nunca, tot).padStart(12) + pct(g.criterio, tot).padStart(13) + pct(g.siempre, tot).padStart(12) + (nTratos / tot).toFixed(2).padStart(12));
}
console.log('\nTratos (aceptando siempre): veces y cumplidos');
for (const [k, [a, b]] of Object.entries(porTipo)) console.log('  ' + k.padEnd(14) + String(a).padStart(5) + '  ' + pct(b, a));
console.log('\nMejoras raras: veces, victorias con ella y, en esas mismas partidas, sin aceptar tratos');
for (const [k, [a, b, c]] of Object.entries(porRara)) console.log('  ' + k.padEnd(14) + String(a).padStart(5) + '  ' + pct(b, a).padStart(5) + pct(c, a).padStart(7));
console.log('\nRegalos que elige el listo: veces y victorias');
for (const [k, [a, b]] of Object.entries(porRegalo)) console.log('  ' + k.padEnd(14) + String(a).padStart(5) + '  ' + pct(b, a));
