// Copia el juego (la web de la carpeta de arriba) a www/, que es lo que Capacitor mete en la app.
// La web es el original: aquí no se edita nada. Lo único que cambia en la copia son las letras: la web las pide a
// Google y la app las lleva dentro (fuentes/, que rehace fuentes.mjs), para que funcione sin conexión.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMAS } from '../data/temas.js';
import { VERSION } from '../data/novedades.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const web = join(aqui, '..'), destino = join(aqui, 'www');
const parar = (texto) => { console.error(texto); process.exit(1); };

for (const x of TEMAS) if (x.fuentes && !existsSync(join(aqui, 'fuentes', x.id + '.css'))) parar(`Faltan las letras del tema «${x.id}»: node fuentes.mjs`);

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino);
for (const d of ['index.html', 'privacidad.html', 'css', 'js', 'data', 'i18n', 'img']) cpSync(join(web, d), join(destino, d), { recursive: true });
cpSync(join(aqui, 'fuentes'), join(destino, 'fuentes'), { recursive: true });

// Cambia un trozo que tiene que salir justo una vez.
function cambiar(fichero, viejo, nuevo) {
  const f = join(destino, fichero), s = readFileSync(f, 'utf8'), trozos = s.split(viejo);
  if (trozos.length !== 2) parar(`${fichero}: esperaba una vez «${viejo}» y hay ${trozos.length - 1}`);
  writeFileSync(f, trozos.join(nuevo));
}
const enlace = readFileSync(join(web, 'index.html'), 'utf8').match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/);
if (!enlace) parar('index.html: no encuentro el enlace a las letras');
cambiar('index.html', '<link rel="preconnect" href="https://fonts.googleapis.com">', '');
cambiar('index.html', enlace[0], 'fuentes/papel.css');
cambiar('js/ui/temas.js', "'https://fonts.googleapis.com/css2?' + m.fuentes + '&display=swap'", "'fuentes/' + id + '.css'");

// Nada de internet: si la web empieza a cargar otra cosa de fuera, que no se cuele sin verla.
const ficheros = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? ficheros(join(d, e.name)) : [join(d, e.name)]);
for (const f of ficheros(destino).filter(x => /\.(html|css|js)$/.test(x) && !x.includes('vendor'))) {
  if (/(?:src|href)\s*=\s*["'`]https?:|url\(\s*["']?https?:|(?:import|fetch)\s*\(\s*["'`]https?:|fonts\.googleapis/.test(readFileSync(f, 'utf8'))) parar(f + ' carga algo de internet: la app no funcionaría sin red.');
}
console.log(`Copiado Disaster v${VERSION} a www/`);
