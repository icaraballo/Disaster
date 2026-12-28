// T-19 fase 2: el jefe de cada pueblo. El último desastre de la temporada es el gran desastre del pueblo,
// sorteado al empezar entre dos y visible desde el primer turno (como el jefe del mapa en Slay the Spire).
// types: los desastres que trae (con intensidad 3). mod: lo que los hace más fuertes:
//   agua (× probabilidad de inundarse), dosCasillas (probabilidad de que el agua llegue una casilla más lejos),
//   tresCasillas (y, si ha llegado, probabilidad de que llegue otra más),
//   escolleraCede (probabilidad de que ceda cada escollera), focos (+ focos de incendio),
//   fuego (se suma a la probabilidad de que arda cada casilla), fuegoTope (casillas de más que puede quemar),
//   rayos (+ edificios que alcanza la tormenta), aludTodas (bajan todas las columnas del nevero),
//   muroCede (probabilidad de que el alud pase cada muro o bosque), sacosCeden (probabilidad de que el agua
//   se lleve los sacos), diqueCede (probabilidad de que ceda cada dique del río),
//   alcanzaDos (probabilidad de que el alud no se pare en el primer edificio y llegue al siguiente),
//   plaga (× lo que se come la plaga) y granjas (la plaga daña todas las granjas).
// Nombre y texto: i18n/es.json, «jefes».
export const JEFES = {
  villarrio: [
    {id: 'veranoNegro', types: ['sequia', 'incendio'], mod: {focos: 5, fuego: 0.2, fuegoTope: 10}},
    {id: 'plagaSiglo', types: ['plaga', 'incendio'], mod: {plaga: 3, granjas: true, focos: 2}}
  ],
  arrieta: [
    {id: 'galerna', types: ['temporal', 'tormenta'], mod: {agua: 1.5, rayos: 5, dosCasillas: 0.5}},
    // v19: el mar tapona el río, que también se desborda (el mar solo no llegaba ni a la mitad de las casas)
    {id: 'marDeFondo', types: ['temporal', 'riada'], mod: {agua: 2, escolleraCede: 0.67, dosCasillas: 1, sacosCeden: 1, diqueCede: 0.5}}
  ],
  altuzarra: [
    {id: 'granAlud', types: ['alud'], mod: {aludTodas: true, muroCede: 0.8, alcanzaDos: 1}},
    {id: 'tormentaMontana', types: ['alud', 'tormenta'], mod: {rayos: 6}}
  ],
  errekalde: [
    {id: 'riadaSiglo', types: ['riada'], mod: {agua: 1.5, dosCasillas: 1, sacosCeden: 0.67, diqueCede: 0.33}},
    {id: 'riadaTemporal', types: ['riada', 'temporal'], mod: {agua: 1.3, dosCasillas: 0.6, sacosCeden: 0.5}}
  ]
};
