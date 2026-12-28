// El botón (o el gesto) «atrás» de Android. Sólo actúa dentro de la app; en la web no hace nada.
import { G } from '../estado.js';
import { UI } from './vista.js';
import { t } from '../i18n.js';

// Qué toca al ir atrás: cierra lo que haya abierto encima (y devuelve 'cerrado'), vuelve al menú o sale.
// La temporada se guarda sola, así que volver al menú no pierde nada.
export function pasoAtras() {
  if (UI.confirma) { UI.confirma = null; return 'cerrado'; }
  if (UI.vistaTema) { UI.vistaTema = null; return 'cerrado'; }
  if (UI.screen === 'game' && G && (G.sel || G.insp != null || UI.persona || G.heat)) {
    G.sel = null; G.insp = null; G.heat = false; UI.persona = null; return 'cerrado';
  }
  if (UI.screen !== 'menu') return 'menu';
  if (UI.howto) { UI.howto = false; return 'cerrado'; }
  return 'salir';
}

export function escucharAtras(dibujar, irA) {
  const cap = window.Capacitor, app = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.App;
  if (!app) return;
  app.addListener('backButton', () => {
    const paso = pasoAtras();
    if (paso === 'menu') irA('menu');
    else if (paso === 'cerrado') dibujar();
    else if (window.confirm(t('ui.salir'))) app.exitApp();
  });
}
