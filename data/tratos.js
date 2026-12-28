// v16 (T-19 fase 3): regalo inicial, tratos y mejoras raras. Nombres y textos: i18n/es.json («regalos»,
// «tratos» y «mejoras»). Lo que hace cada cosa está en js/tratos.js.

// Regalo inicial: al empezar la temporada se elige 1 de 3; el último es muy bueno, pero tiene un precio.
export const REGALOS = ['madera', 'piedra', 'dinero', 'persona', 'animo'];
export const REGALOS_PRECIO = ['adelanto', 'observatorio', 'cuadrilla', 'almacen'];
export const REGALO = {
  madera: 4, piedra: 3, dinero: 30, animo: 12,
  adelantoDinero: 15,                                   // una mejora de tu alcalde ya puesta
  observatorioDinero: 10, observatorioMadera: 5,       // el observatorio ya hecho, con madera dentro (v18: ahora construirlo es barato)
  cuadrillaPersonas: 2, cuadrillaComida: 10,           // dos personas más
  almacenMadera: 5, almacenPiedra: 4, almacenDinero: 25 // materiales de todo, con un turno menos al empezar
};

// Tratos: un objetivo a la vista en un desastre más fuerte, a cambio de una mejora rara.
export const TRATOS = ['casa', 'rasguno', 'salvo', 'ayuntamiento', 'puesto'];
export const RASGUNO_MAX = 1;                          // edificios dañados que permite «Ni un rasguño»
// Lo que hace más fuerte el desastre del trato (las mismas piezas que los jefes, data/jefes.js). «Con lo
// puesto» no lo lleva: su precio es el turno de menos.
export const TRATO_MOD = {agua: 1.3, dosCasillas: 0.3, sacosCeden: 0.25, rayos: 2, focos: 2, muroCede: 0.3};
// Cuántos por temporada (probabilidad de 0, 1 y 2) y cuándo: sólo en los desastres 2 a 7 (índices 1 a 6), más
// a menudo al principio, porque un premio tarde se disfruta poco.
export const TRATOS_CUANTOS = [0.15, 0.45, 0.4];
export const TRATOS_PESO = {1: 3, 2: 3, 3: 3, 4: 2, 5: 1, 6: 1};
// Desastres que pueden dañar edificios. Sólo hay trato si las dos opciones del parte lo son: así el premio no
// sale gratis con una sequía y el trato no delata cuál de las dos llega.
export const DANAN = ['riada', 'temporal', 'incendio', 'tormenta', 'alud'];
export const PUESTO_MAX = 2;                           // y «Con lo puesto»
export const TRATO_RIESGO_MINIMO = 0.06;               // la casa (o el ayuntamiento) tiene que correr peligro con las dos

// Mejoras raras: sólo se consiguen cumpliendo un trato.
export const RARAS = ['campana', 'noSeRinde', 'hombro', 'tierraFirme', 'cobre', 'escarmentados', 'solera', 'trueque'];
export const RARAS_TARDE = ['campana', 'noSeRinde', 'hombro']; // las que sirven aunque sólo quede el jefe
export const TARDE_DESDE = 5;                          // desde el desastre 6, sólo ésas (o «solera» con la casa)
export const CAMPANA_MATERIALES = 6;                   // madera y piedra que traen antes del jefe
export const ESCARMIENTO = 2;                         // puntos de intensidad que pierde un desastre repetido
export const NO_SE_RINDE_MORAL = 15;                   // seguir con el mínimo de vecinos cuesta ánimo
export const TIERRA_FIRME_TOPE = 45;                   // la ladera nunca pasa de aquí
export const TRUEQUE_COMIDA = 10;                      // cada tanta comida que queda tras un desastre, 1 de madera
