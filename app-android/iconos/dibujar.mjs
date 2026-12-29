// Dibuja los originales del icono y la pantalla de arranque (una casa del pueblo entre el rayo y la riada) en
// ../assets/, de donde `npx -p @capacitor/assets@4.0.0 capacitor-assets generate --android` saca todos los tamaños.
// Uso: node iconos/dibujar.mjs  (necesita Chrome; ruta en CHROME o la de Windows por defecto)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const salida = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FONDO = '#26333D';
mkdirSync(salida, { recursive: true });

// Caja de 100×100, con los colores del tablero.
const DIBUJO = `
  <path d="M70 4 L52 30 L63 30 L55 48 L80 22 L68 22 L78 4 Z" fill="#F2B632"/>
  <path d="M22 50 L50 30 L50 84 L22 84 Z" fill="#F3ECDD"/>
  <path d="M50 30 L78 50 L78 84 L50 84 Z" fill="#DCCFB4"/>
  <path d="M12 54 L50 24 L50 37 L18 62 Z" fill="#D9602C"/>
  <path d="M50 24 L88 54 L82 62 L50 37 Z" fill="#B0481B"/>
  <rect x="31" y="58" width="11" height="12" fill="#26333D"/>
  <rect x="58" y="58" width="12" height="26" fill="#7A4A2A"/>
  <path d="M4 80 Q15 70 27 80 T50 80 T73 80 T96 80 L96 90 Q90 98 80 98 L20 98 Q10 98 4 90 Z" fill="#3F7FB0"/>
  <path d="M4 80 Q15 70 27 80 T50 80 T73 80 T96 80" fill="none" stroke="#A9D3EC" stroke-width="3.5" stroke-linecap="round"/>`;

// lado: tamaño de la imagen; escala: qué parte ocupa el dibujo; fondo: color o null (transparente).
function dibujar(nombre, lado, escala, fondo) {
  const h = lado * escala, x = (lado - h) / 2;
  const f = join(tmpdir(), `ds-${nombre}.html`);
  writeFileSync(f, `<!doctype html><style>html,body{margin:0;background:${fondo || 'transparent'};overflow:hidden}</style>
<svg width="${lado}" height="${lado}">${escala ? `<svg x="${x}" y="${x}" width="${h}" height="${h}" viewBox="0 0 100 100">${DIBUJO}</svg>` : ''}</svg>`);
  execFileSync(chrome, ['--headless', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${lado},${lado}`, `--screenshot=${join(salida, nombre)}`, pathToFileURL(f).href], { stdio: 'ignore' });
  rmSync(f);
  console.log(`assets/${nombre}`);
}

dibujar('icon-only.png', 1024, 0.72, FONDO);        // icono clásico (móviles antiguos) y el de Play
dibujar('icon-foreground.png', 1024, 0.52, null);   // capa delantera del icono adaptable: cabe en la zona segura
dibujar('icon-background.png', 1024, 0, FONDO);     // capa trasera: sólo el fondo
dibujar('splash.png', 2732, 0.16, FONDO);           // pantalla de arranque
dibujar('splash-dark.png', 2732, 0.16, FONDO);
