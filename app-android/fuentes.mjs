// Baja las letras de cada tema (data/temas.js) y las deja en fuentes/, para que la app funcione sin internet.
// Sólo hace falta repetirlo si cambian las letras de un tema: `node fuentes.mjs`. Lo que baja va al repo.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMAS } from '../data/temas.js';

const destino = join(dirname(fileURLToPath(import.meta.url)), 'fuentes');
rmSync(destino, { recursive: true, force: true });
mkdirSync(destino);

// Google da woff2 (y las variables) sólo a los navegadores que conoce.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const bajar = async (url, opciones) => { const r = await fetch(url, opciones); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
const ficheros = new Map(), familias = new Set();   // url → nombre (varios temas comparten letra)

for (const tema of TEMAS.filter(x => x.fuentes)) {
  const css = await (await bajar('https://fonts.googleapis.com/css2?' + tema.fuentes + '&display=swap', { headers: { 'User-Agent': UA } })).text();
  // Sólo los trozos con las letras que usa el castellano.
  const trozos = [...css.matchAll(/\/\* (latin|latin-ext) \*\/\s*(@font-face \{[^}]*\})/g)];
  if (!trozos.length) throw new Error('Sin letras latinas en el tema ' + tema.id);
  let salida = '';
  for (const [, , bloque] of trozos) {
    const url = bloque.match(/url\((https:[^)]+\.woff2)\)/)[1], familia = bloque.match(/font-family: '([^']+)'/)[1];
    familias.add(familia);
    if (!ficheros.has(url)) {
      const nombre = familia.toLowerCase().replace(/\W+/g, '-') + '-' + (ficheros.size + 1) + '.woff2';
      writeFileSync(join(destino, nombre), Buffer.from(await (await bajar(url)).arrayBuffer()));
      ficheros.set(url, nombre);
    }
    salida += bloque.replace(url, ficheros.get(url)) + '\n';
  }
  writeFileSync(join(destino, tema.id + '.css'), salida);
}
// La licencia (OFL) exige que su texto vaya con las letras.
for (const f of familias) {
  const slug = f.toLowerCase().replace(/\W+/g, '');
  writeFileSync(join(destino, `OFL-${slug}.txt`), await (await bajar(`https://raw.githubusercontent.com/google/fonts/main/ofl/${slug}/OFL.txt`)).text());
}
console.log(`${ficheros.size} letras de ${familias.size} familias para ${TEMAS.filter(x => x.fuentes).length} temas`);
