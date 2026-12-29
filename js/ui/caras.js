// v20: las caras de la gente, dibujadas en SVG. Los vecinos con historia traen la suya (data/vecinos.js); la de los
// demás sale de su nombre, siempre la misma. El gesto cambia con lo que sienten. Sólo dibuja.
import { OFICIOS } from '../../data/gente.js';
import { hashStr } from '../azar.js';
import { ficha, vecinoDe, confianza } from '../vecinos.js';

const PIELES = ['#F0CDAE', '#E9BE98', '#DDA77F', '#C98F66', '#A8714C'];
const PELOS = ['#2B2320', '#4A3020', '#6B3E26', '#A8733C', '#8D8C88', '#B4472B'];
const CORTES = {f: ['melena', 'mono', 'rizado', 'flequillo'], m: ['corto', 'flequillo', 'calvo', 'boina']};

function rasgos(w) {
  const v = vecinoDe(w); if (v) return ficha(v).cara;
  const h = hashStr('cara-' + w.name), de = (l, k) => l[(h >>> k) % l.length];
  return {piel: de(PIELES, 2), pelo: de(PELOS, 6), corte: de(CORTES[w.g] || CORTES.m, 11), barba: w.g === 'm' && (h >>> 15) % 3 === 0, gafas: (h >>> 18) % 5 === 0, ropa: OFICIOS[w.of].color};
}

const DETRAS = {
  melena: (c) => '<path d="M13 30C11 12 53 12 51 30L53 49H11Z" fill="' + c + '"/>',
  mono: (c) => '<circle cx="32" cy="8.500" r="6.500" fill="' + c + '"/>',
  rizado: (c) => '<g fill="' + c + '"><circle cx="17" cy="22" r="8"/><circle cx="47" cy="22" r="8"/><circle cx="14" cy="33" r="7"/><circle cx="50" cy="33" r="7"/><circle cx="25" cy="14" r="8"/><circle cx="39" cy="14" r="8"/></g>'
};
const DELANTE = {
  melena: (c) => '<path d="M17 29C17 13 47 13 47 29C42 21 34 20 29 20C24 21 19 24 17 29Z" fill="' + c + '"/>',
  mono: (c) => '<path d="M17 28C17 12 47 12 47 28C41 19 23 19 17 28Z" fill="' + c + '"/>',
  rizado: (c) => '<g fill="' + c + '"><circle cx="23" cy="18" r="5.500"/><circle cx="32" cy="16" r="6"/><circle cx="41" cy="18" r="5.500"/></g>',
  flequillo: (c) => '<path d="M16.500 30C14 12 50 11 47.500 30L45 23L38 25L40 20L29 26L30 21L19 25Z" fill="' + c + '"/>',
  corto: (c) => '<path d="M17 28C15 13 49 13 47 28L45 22C37 18 27 18 19 22Z" fill="' + c + '"/>',
  calvo: (c) => '<path d="M17 33L16.500 26L19 27ZM47 33L47.500 26L45 27Z" fill="' + c + '"/>',
  boina: (c) => '<path d="M17 31L17 24H47L47 31L45 26H19Z" fill="' + c + '"/><path d="M12 22C13 10 51 8 52 20C52 25 14 27 12 22Z" fill="#2F3A46"/><circle cx="33" cy="11" r="1.800" fill="#2F3A46"/>'
};
// cejas, ojos y boca de cada gesto
const GESTOS = {
  contento: '<path d="M22 27.500q3-2 6 0M36 27.500q3-2 6 0"/><path d="M23 33q2.500-3 5 0M36 33q2.500-3 5 0"/><path d="M25.500 40q6.500 6.500 13 0" />',
  normal: '<path d="M22 28.500q3-1.500 6 0M36 28.500q3-1.500 6 0"/><circle cx="25.500" cy="33" r="1.100"/><circle cx="38.500" cy="33" r="1.100"/><path d="M27.500 42q4.500 1.500 9 0"/>',
  pide: '<path d="M22 29l6-2.500M42 29l-6-2.500"/><circle cx="25.500" cy="33.500" r="1.300"/><circle cx="38.500" cy="33.500" r="1.300"/><path d="M28.500 42.500q3.500-1.500 7 0"/>',
  dolido: '<path d="M22 27.500l6 2M42 27.500l-6 2"/><path d="M23.500 33.500h4M36.500 33.500h4"/><path d="M27 43.500q5-3.500 10 0"/>'
};
// Lo que siente ahora mismo, si nadie dice otra cosa.
export function gesto(w) { const v = vecinoDe(w); if (!v) return w.inj ? 'dolido' : 'normal'; const c = confianza(v); return c > 0 ? 'contento' : (c < 0 || w.inj ? 'dolido' : 'normal'); }

export function cara(w, g) {
  const r = rasgos(w), piel = '" fill="' + r.piel + '"';
  return '<svg xmlns="http://www.w3.org/2000/svg" class="cara" viewBox="0 0 64 64" aria-hidden="true">'
    + (DETRAS[r.corte] ? DETRAS[r.corte](r.pelo) : '')
    + '<path d="M8 64C9 51 20 50 32 50S55 51 56 64Z" fill="' + r.ropa + '"/><path d="M27 43h10v8q-5 5-10 0Z' + piel + '/>'
    + '<ellipse cx="32" cy="32" rx="15.500" ry="16.500" fill="' + r.piel + '"/>'
    + (r.barba ? '<path d="M17 34C18 53 46 53 47 34C45 39 41 38.500 38 38Q32 36.500 26 38C23 38.500 19 39 17 34Z" fill="' + r.pelo + '"/>' : '')
    + (DELANTE[r.corte] || DELANTE.corto)(r.pelo)
    + '<g fill="none" stroke="' + (r.barba ? '#1F1A17' : '#3A2A22') + '" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round">' + GESTOS[g || gesto(w)] + '</g>'
    + (r.gafas ? '<g fill="rgba(255,255,255,.18)" stroke="#23262B" stroke-width="1.600"><circle cx="25.500" cy="33" r="5.200"/><circle cx="38.500" cy="33" r="5.200"/><path d="M30.700 32.500h2.600"/></g>' : '')
    + (w.inj ? '<g transform="rotate(-18 42 22)"><rect x="36" y="19" width="13" height="6" rx="2" fill="#F6E3C8" stroke="#C9A77D" stroke-width=".8"/></g>' : '')
    + '</svg>';
}
