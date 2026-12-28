// La app de Android: la versión es la del juego, las letras van dentro y «atrás» no saca del juego sin querer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { cargarTextosDeDisco } from './bots.mjs';
import { VERSION } from '../data/novedades.js';
import { TEMAS } from '../data/temas.js';
import { G } from '../js/estado.js';
import { newGame } from '../js/partida.js';
import { UI } from '../js/ui/vista.js';
import { pasoAtras } from '../js/ui/atras.js';

cargarTextosDeDisco();
const ruta = (r) => new URL('../app-android/' + r, import.meta.url);

test('app: la versión de Android es la del juego', () => {
  assert.equal(readFileSync(ruta('android/app/build.gradle'), 'utf8').match(/versionName "([^"]+)"/)[1], VERSION);
});

test('app: cada tema lleva sus letras dentro, y son las que pide', () => {
  for (const x of TEMAS.filter(y => y.fuentes)) {
    const css = readFileSync(ruta('fuentes/' + x.id + '.css'), 'utf8');
    assert.ok(!/https?:/.test(css), x.id + ': pide letras a internet');
    for (const [, f] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(ruta('fuentes/' + f)), 'falta ' + f);
    for (const [, familia] of x.fuentes.matchAll(/family=([^:&]+)/g)) assert.ok(css.includes(`'${familia.replace(/\+/g, ' ')}'`), `${x.id}: falta ${familia} (node fuentes.mjs)`);
  }
});

test('atrás: primero cierra lo de encima, luego vuelve al menú y sólo allí pregunta si sales', () => {
  newGame({town: 'villarrio', alc: 'ingeniera', semilla: 1}); G.phase = 'prep';
  Object.assign(UI, {screen: 'game', persona: null, vistaTema: null, confirma: null, howto: false});
  G.sel = 'sacos'; assert.equal(pasoAtras(), 'cerrado'); assert.equal(G.sel, null);
  G.insp = 3; assert.equal(pasoAtras(), 'cerrado'); assert.equal(G.insp, null);
  G.heat = true; assert.equal(pasoAtras(), 'cerrado'); assert.equal(G.heat, false);
  assert.equal(pasoAtras(), 'menu');
  UI.screen = 'aspecto'; UI.vistaTema = 'noche'; assert.equal(pasoAtras(), 'cerrado'); assert.equal(pasoAtras(), 'menu');
  UI.screen = 'menu'; UI.confirma = 'start'; assert.equal(pasoAtras(), 'cerrado');
  UI.howto = true; assert.equal(pasoAtras(), 'cerrado'); assert.equal(pasoAtras(), 'salir');
});
