// Números del equilibrio compartidos por los desastres (js/desastres.js) y por el mapa de
// riesgo (js/riesgo.js): si cambia uno aquí, cambian los dos a la vez.
import { clamp } from '../js/util.js';

export const TURNOS_PREPARACION = 3; // turnos normales antes de cada desastre
export const TEMPORADA = 8;          // desastres por temporada
export const VECINOS_INICIO = 40;    // con los que empieza la temporada
export const VECINOS_MINIMOS = 30;   // por debajo, el pueblo se vacía (22 en la v3; 30 desde T-12)
export const DIQUE_ARRASTRE = 0.6;   // parte de la riada que un dique empuja río abajo
export const DIQUE_BARATO_CEDE = 0.35;
export const TERRAPLEN_ARRASTRE = 0.3; // parte del agua que un terraplén junto al río empuja río abajo
// El agua que llega a unas ruinas o a un solar pasa a la casilla de detrás con esta probabilidad.
export const PASA_AGUA = {U: 0.5, V: 1};

// Casas y familias (T-12, revisado con Iñigo el 21-11): los vecinos sólo bajan cuando una familia se
// va del pueblo; dañarse o caer en ruinas pesa en la moral.
export const FAMILIAS_POR_CASA = 2;
export const VECINOS_FAMILIA_SE_VA = 5;  // una familia que se va del pueblo para siempre
export const MORAL_DANO_CASA = 6;        // la casa se daña (la familia sigue en ella)
export const VECINOS_CASA_DANADA = 2;    // parte de la familia se marcha si se daña su casa sin evacuar (decidido el 21-11)
export const MORAL_DANO_EDIFICIO = 6;    // se daña otro edificio (ayuntamiento, granja, observatorio, aljibe, refugio)
export const MORAL_RUINAS = 10;           // la casa cae en ruinas y la familia tiene que irse de ella
export const MORAL_FAMILIA_SE_VA = 6;    // además de los vecinos, cuando una familia se va del pueblo
// El refugio (21-11): plazas (familias) y comida por desastre allí: 1, 2, 3… por familia.
export const REFUGIO_PLAZAS = 3;
export const MORAL_REFUGIO_LLENO = 4;    // decir que no a una familia que pide entrar
// La previsión se afina en cada turno (T-12 §B.6; previsión honesta en T-17): rango de la confianza
// del parte (pFav, siempre >= 50 %), por nivel de precisión (1-3, obsLevel) y por turno (1-3).
// Con menos turnos se pierden los primeros. El % mostrado es la probabilidad real de acierto.
export const PREVISION = {
  1: [[54, 67], [62, 75], [68, 82]],
  2: [[65, 78], [74, 86], [80, 92]],
  3: [[76, 88], [84, 94], [90, 98]],
  0: [[50, 58], [54, 64], [58, 70]]    // T-19: el agricultor desconfía del parte (un nivel por debajo)
};
export const MEMORIA_BONUS = 8;           // +8 % de fiabilidad si el desastre ya ha golpeado esta temporada
export const ENFRIAMIENTO_DESASTRE = 0.5; // factor sobre el peso de un tipo cada vez que sale en la temporada

// Medallas (T-12 §B.7), al acabar la temporada. No cambian la puntuación ni el ranking.
export const MEDALLAS = ['bronce', 'plata', 'oro'];
export const MEDALLA_PLATA = {vecinos: 34, moral: 40};
export const MEDALLA_ORO = {vecinos: 40, moral: 45}; // y ninguna casa en ruinas ni solar

// La moral pesa poco a poco (T-12 §B.5): personas desanimadas al empezar la preparación.
export const DESANIMO = [{desde: 50, n: 0}, {desde: 30, n: 1}, {desde: 0, n: 2}];
export const desanimados = (moral) => DESANIMO.find(d => moral >= d.desde).n;
// Escalada (T-12): intensidad 1 en los desastres 1-2, 2 en el 3-5 y 3 en el 6-8 (índices desde 0).
export const INTENSIDAD = (idx) => idx < 2 ? 1 : (idx < 5 ? 2 : 3);
// Desastres dobles: probabilidad desde el desastre COMBO_DESDE (índice) y en el último.
export const COMBO_DESDE = 4;
export const COMBO_P = 0.6;   // v18: antes 0,4 (la dificultad, en la segunda mitad)
export const COMBO_P_ULTIMO = 1;
export const SEMILLA_RETO = 'villarrio-'; // prefijo de la semilla del reto diario (no cambiarlo: cambiaría los retos)

// pg = peligro del pueblo (data/pueblos.js, 1 si no tiene): la dificultad de cada pueblo (T-12 §B.8).
export const riadaP = (I, riadaMult, bomba, pg = 1) => (0.12 + 0.1*I) * riadaMult * pg - (bomba ? 0.08 : 0);
export const temporalP = (I, bomba, pg = 1) => (0.15 + 0.12*I) * pg - (bomba ? 0.05 : 0);
export const aludP = (I, riesgo, pg = 1) => clamp((0.12*I + riesgo/250) * pg, 0, 0.8);
// v18: antes 0,6 + 0,2·I y dos casillas desde la intensidad 2: la ladera era lo que más dañaba en casi todos los pueblos.
export const DESLIZ_BASE = 0.42, DESLIZ_I = 0.14;
export const deslizamientoP = (riesgo, mult, I, pg = 1) => (riesgo/100) * mult * (DESLIZ_BASE + DESLIZ_I*I) * pg;
// T-21 (v12): 2 + I + redondeo(pg − 1), 6-9 rayos; antes 3 + I + redondeo(3·(pg − 1)), 12-17, que
// alcanzaban casi todo el pueblo y hacían de la primera tormenta una lotería.
// (v18: con tope, para que subir el peligro de un pueblo no pase de los 9 rayos decididos en la v12)
export const rayosTormenta = (I, pg = 1) => 2 + I + Math.min(4, Math.round(pg - 1)); // edificios que alcanza una tormenta
export const PARARRAYOS_AGUANTA = 3;     // rayos que para un pararrayos antes de quemarse (T-21: se gasta)
// Lo que sube el riesgo de la ladera cada persona y turno (T-21: antes 4, 6 y 3).
export const LADERA_TALAR = 6;
export const LADERA_CANTERA = 9;
export const LADERA_CANTERO = 5;
// Focos de un incendio. v18: crecen con la intensidad (antes I + 2·(pg − 1), casi iguales en el primero que en el
// último) y el peligro del pueblo los sube hasta un tope.
export const FOCOS_TOPE = 18, FOCOS_I = 0.42;
export const focosIncendio = (I, pg = 1) => Math.round(Math.min(FOCOS_TOPE, 1 + 2 * (pg - 1)) * FOCOS_I * I);
export const deslizamientoCasillas = () => 1;

// v18: talar sin bosques en pie. De los quemados aún se saca algo de leña (antes, sin bosques no había madera en
// el resto de la temporada, y por eso Repoblación valía más que las maestras).
export const TALAR_BOSQUE = 2, TALAR_QUEMADO = 1;
export const REPOBLAR_BOSQUES = 2;               // bosques quemados que devuelve la Repoblación
// v18: los heridos cuentan: curarlos cuesta dinero y, si no llega, moral.
export const HERIDO_DINERO = 2, HERIDO_MORAL = 1;
// v18: lo que pesan los tres que no dañan edificios (antes 3, 4 y 3 de moral, y la ola 1 herido por intensidad)
export const MORAL_SEQUIA = 4, MORAL_OLA = 5, MORAL_PLAGA = 4, OLA_HERIDOS = 2;
// v18: encargar piedra con el dinero que sobra; cada encargo de la misma preparación cuesta más.
export const ENCARGO_PIEDRA = 2, ENCARGO_DINERO = 24, ENCARGO_SUBE = 12;
export const OBSERVATORIO_COSTE = {madera: 2};
export const FOCOS_PRADO = 0.5;                  // parte de los focos que prende en prados cuando faltan bosques
export const ALJIBE_COSTE = {piedra: 2, madera: 1};
export const EVAC_RAPIDA_EXTRA = 2;              // familias que caben de más en el refugio con la evacuación rápida
export const SILOS_COMIDA = 10, SILOS_CADA = 2, SILOS_TOPE = 10;   // +1 de dinero por cada 2 de comida guardada
export const VOLUNTARIOS_LADERA = 10;            // desgaste que quitan los voluntarios del monte

// Alcaldes con identidad propia (pasiva + acción exclusiva + defecto direccional).
export const INGENIERA_PIEDRA_INI = 2;
export const INGENIERA_REPARAR_EXTRA = 1;       // reparar edificio dañado cuesta +1 madera (defecto)
export const INGENIERA_RUINAS_EXTRA = 1;        // reparar ruinas cuesta +1 madera (defecto)
export const CONTRAFUERTE_COSTE = {piedra: 2, madera: 1};

export const ENFERMERA_MURO_EXTRA = 1;          // diques, escolleras y muros cuestan +1 piedra (defecto)
export const ENFERMERA_RAYO_EXTRA = 5;          // pararrayos +5 dinero (defecto)
export const ENFERMERA_REFUGIO_COSTE = {madera: 3, piedra: 1};
export const EVAC_RAPIDA_DINERO = 8;            // evacuar sin gastar trabajador (además de la comida de entrada)

export const AGRICULTOR_COMIDA_INI = 20;
export const AGRICULTOR_GRANJA_BONUS = 3;
export const GRANJA_REFORZADA_COSTE = {piedra: 1, dinero: 12};
export const GRANJA_REFORZADA_COMIDA = 2;       // +2 comida por trabajador por cada granja reforzada sana
export const GRANJA_REFORZADA_MORAL = 2;        // +2 moral tras cada desastre por cada granja reforzada sana
export const GRANJA_REFORZADA_SEQUIA = 3;       // comida que salva cada granja reforzada en una sequía
export const GRANJA_REFORZADA_PLAGA = 0.5;      // multiplicador de pérdidas de plaga por cada granja reforzada

export const METEOROLOGA_OBRA_EXTRA = 1;        // diques, escolleras, muros y refugio cuestan +1 material (defecto)
export const SONDEO_DINERO = 14;                // confirmar al 100 % el desastre real (sin observatorio)
export const SONDEO_DINERO_OBS = 6;             // con observatorio sano cuesta menos de la mitad

export const TESORERO_MORAL_INI = 62;           // arranca con moral más baja (defecto)
export const TESORERO_DINERO_INI = 35;
export const TESORERO_RECAUDAR_BONUS = 8;
export const TESORERO_MORAL_RECAUDAR = 4;       // recaudar quita el doble de moral (defecto)
export const TESORERO_MORAL_COMERCIANTE = 2;
export const TESORERO_SACOS_DINERO = 5;
export const TESORERO_RAYO_DINERO = 10;
export const SUBCONTRATA_COSTE = {reparar: 18, ruinas: 32, solar: 46, terraplen: 22};

// T-19 (v13): mejoras propias de cada alcalde (dos caminos de tres, encadenados por una «pieza»),
// maestras (al completar un camino) y mejoras comunes nuevas.
export const OFERTA_PROPIAS = 2;                // tras cada desastre: 2 mejoras de tu alcalde y 1 común
export const OFERTA_PESO_CAMINO = 3;            // las de un camino ya empezado salen 3 veces más
// Comunes
export const BOMBAS_SALVAN = 2;                 // edificios que las bombas salvan en cada riada o temporal
export const COCINA_COMIDA = 20, COCINA_MORAL = 3;   // con 20 de comida tras comer, +3 de moral
export const HERRERIA_AGUANTA = 1;              // rayos de más que aguanta cada pararrayos
// Ingeniera (pieza: contrafuerte / dique)
export const HORMIGON_MORAL = 3;                // cada golpe que para un contrafuerte
export const HORMIGON_PIEDRA = 1;               // el contrafuerte cuesta 1 piedra menos
export const MANTENIMIENTO_DINERO = 3, MANTENIMIENTO_LADERA = 3;   // tras cada desastre, por cada muro o dique en pie
export const MURO_LADERA = 15, ESCALONADO_LADERA = 30;   // riesgo de ladera que baja un muro en la ladera (escalonado: el doble)
export const PRESA_MUROS = 2;                   // muros de ladera con los que, con la gran presa, ya no hay deslizamientos
// Agricultor (pieza: granja reforzada / familia en el refugio)
export const CAMPO_COSTE = {madera: 3};         // convertir un prado en granja (nuevos campos)
export const FERIA_MORAL = 3, FERIA_DINERO = 5; // tras cada desastre, por cada granja reforzada sana
export const MODELO_FACTOR = 2;                 // granjas modelo: la granja reforzada rinde el doble
export const REFUGIO_AMPLIADO = 2;              // plazas de más
export const HUERTA_MORAL = 2;                  // tras cada desastre, por cada familia del refugio
export const PAN_COMIDA = 2;                    // evacuar sin persona: comida de más
// Meteoróloga (pieza: sondeo / turno de preparación)
export const PLAN_DESDE = 3;                    // plan de emergencia: obras a mitad desde este turno
export const ALERTA_COMIDA = 3;                 // el turno de más de la alerta temprana, en cada preparación
// Tesorero (pieza: casa que cae y se arregla / dinero guardado)
export const SEGURO_DINERO = 40;                // por casa que cae en ruinas
export const CONSTRUCTORA_DESCUENTO = 0.4;
export const VIVIENDAS_VECINOS = 2;             // vecinos que vuelven con cada casa que arregla la subcontrata
export const PRESTAMO_DINERO = 100, PRESTAMO_CUOTA = 10, PRESTAMO_IMPAGO_MORAL = 4;
export const MECENAZGO_CADA = 20, MECENAZGO_MORAL = 2, MECENAZGO_TOPE = 10;   // moral por cada 20 de dinero guardado
export const VERBENA = {dinero: 25, moral: 15};
// v19, con el mercado fijo: una verbena por preparación, desde el ayuntamiento (dinero por moral)
export const VERBENA_PREP = {dinero: 30, moral: 20};
// Enfermera (pieza: familia en el refugio / persona trabajando)
export const AGRADECIDOS_MORAL = 2, AGRADECIDOS_COMIDA = 1;   // tras cada desastre, por cada familia en el refugio
export const CUIDADOS_CASAS = 2;                // casas recién dañadas que atiende cada médica sana (1 vecino cada una)
// Maestras
export const PRESA_FACTOR = 0.25;               // riadas y temporales inundan la cuarta parte
export const BLINDAJE_CASAS = 1;                // contrafuertes gratis por preparación
export const ABUNDANCIA_VECINOS = 2;            // por granja reforzada sana tras cada desastre
// v19: la moral llega al empezar cada preparación (antes, tras el desastre: con la moral a 0 te salvaba de perder,
// y por eso valía el doble que las demás maestras) y recaudar quita la mitad (antes, nada).
export const PAZ_SOCIAL_MORAL = 4, PAZ_SOCIAL_RECAUDAR = 0.5;
export const FONDO_GRATIS = 2;                  // subcontratas gratis por preparación
export const COMUNAL_PLAZAS = 3;                // plazas de más del refugio comunal
