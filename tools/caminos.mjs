// T-19: ¿seguir el camino de tu alcalde gana a jugar genérico? Por alcalde y pueblo: el listo (elige su
// camino según lo que le sale), el genérico (sin estilo propio: coge común o propia sin apostar por un
// camino) y un bot por cada camino. Mismas semillas para todos.
// Uso: npm run caminos [-- partidas] [alcalde]      (por defecto 250 partidas por casilla)
import { cargarTextosDeDisco, listo, generico, camino, CAMINOS, simular } from '../tests/bots.mjs';
import { TOWNS } from '../data/pueblos.js';

cargarTextosDeDisco();
const n = +(process.argv[2] || 250);
const alcs = process.argv[3] ? [process.argv[3]] : Object.keys(CAMINOS);
for (const alc of alcs) {
  console.log(`\n${alc} (${n} partidas por casilla; % de victorias)`);
  console.log('pueblo      listo  genérico  ' + CAMINOS[alc].map(c => c.padEnd(10)).join(''));
  for (const town of Object.keys(TOWNS)) {
    const f = (bot) => simular(bot, {town, alc, n}).pct.toFixed(0).padStart(5);
    console.log(town.padEnd(11) + f(listo) + '    ' + f(generico) + '  ' + CAMINOS[alc].map(c => f(camino(c)).padEnd(10)).join(''));
  }
}
