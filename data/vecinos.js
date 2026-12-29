// v20: los vecinos con historia propia. Los oficios son los mismos en todos los pueblos (el juego los necesita); las
// personas, no: cada pueblo tiene las suyas. En cada temporada salen PROTAGONISTAS de ellas, para que dé tiempo a conocerlas.
// Cada uno ocupa el puesto de una persona de las que empiezan en el pueblo, según su oficio (of), y le cambia el
// nombre y la cara: no toca ni la casa ni lo que sabe hacer.
// pide: qué puede pedir (js/vecinos.js, TIPOS). Lo que dice cada cual: i18n/es.json, «vecinos».
export const VECINOS = {
  villarrio: [
    {id:'edurne', of:'agricultor', nombre:'Edurne', g:'f', pide:['casa','reparar','aljibe'],
      cara:{piel:'#E9BE98', pelo:'#6B3E26', corte:'mono', ropa:'#A88420'}},
    {id:'joseba', of:'lenador', nombre:'Joseba', g:'m', pide:['bosque','casa','reparar'],
      cara:{piel:'#DDA77F', pelo:'#8D8C88', corte:'boina', barba:true, ropa:'#4E7A4F'}},
    {id:'rosa', of:'comerciante', nombre:'Rosa', g:'f', pide:['recaudar','casa','reparar'],
      cara:{piel:'#F0CDAE', pelo:'#B4472B', corte:'rizado', ropa:'#B07A12'}},
    {id:'iker', of:'peon', nombre:'Iker', g:'m', pide:['observatorio','casa','reparar'],
      cara:{piel:'#C98F66', pelo:'#2B2320', corte:'flequillo', ropa:'#6E7F8D'}},
    {id:'amaia', of:'medico', nombre:'Amaia', g:'f', pide:['comida','refugio','casa','reparar'],
      cara:{piel:'#E4B48D', pelo:'#2E2A2E', corte:'melena', gafas:true, ropa:'#2F6B9A'}}
  ],
  arrieta: [
    {id:'nerea', of:'comerciante', nombre:'Nerea', g:'f', pide:['recaudar','casa','observatorio','reparar'],
      cara:{piel:'#D79C72', pelo:'#3A2A22', corte:'mono', ropa:'#B07A12'}},
    {id:'koldo', of:'albanil', nombre:'Koldo', g:'m', pide:['dique','casa','refugio','reparar'],
      cara:{piel:'#E0AC86', pelo:'#B9B6B0', corte:'calvo', barba:true, ropa:'#B5502E'}},
    {id:'anton', of:'lenador', nombre:'Anton', g:'m', pide:['bosque','casa','comida','reparar'],
      cara:{piel:'#EBC29E', pelo:'#8A4B2A', corte:'corto', barba:true, gafas:true, ropa:'#4E7A4F'}}
  ],
  altuzarra: [
    {id:'benita', of:'agricultor', nombre:'Benita', g:'f', pide:['comida','casa','refugio','reparar'],
      cara:{piel:'#E2B490', pelo:'#C9C6C0', corte:'mono', ropa:'#A88420'}},
    {id:'xabier', of:'bombero', nombre:'Xabier', g:'m', pide:['muro','observatorio','casa','reparar'],
      cara:{piel:'#CF9A72', pelo:'#2B2320', corte:'corto', ropa:'#C2531F'}},
    {id:'leire', of:'cantero', nombre:'Leire', g:'f', pide:['cantera','muro','casa','reparar'],
      cara:{piel:'#F0CDAE', pelo:'#A8733C', corte:'melena', ropa:'#7E7A74'}}
  ],
  errekalde: [
    {id:'matilde', of:'peon', nombre:'Matilde', g:'f', pide:['dique','casa','recaudar','reparar'],
      cara:{piel:'#C98F66', pelo:'#D8D5CF', corte:'rizado', ropa:'#5C7F9A'}},
    {id:'unai', of:'agricultor', nombre:'Unai', g:'m', pide:['casa','comida','aljibe','reparar'],
      cara:{piel:'#E9BE98', pelo:'#6B3E26', corte:'flequillo', barba:true, ropa:'#A88420'}},
    {id:'lucia', of:'medico', nombre:'Lucía', g:'f', pide:['refugio','comida','casa','reparar'],
      cara:{piel:'#A8714C', pelo:'#2B2320', corte:'melena', ropa:'#2F6B9A'}}
  ]
};
export const PROTAGONISTAS = 3;   // con cinco, cada uno salía una vez y media y no te quedabas con ninguno

// Cuántos llaman a tu puerta en cada desastre de la temporada (0: nadie pide nada; 2: hay que elegir a quién).
// Cada temporada sale una de estas pautas.
export const PAUTAS = [[1,0,2,1,0,2,1,1], [1,1,0,2,1,0,2,1], [1,0,1,2,0,1,2,1]];

export const CASA_PELIGRO = 0.2;    // desde qué riesgo alguien pide que protejas su casa
export const CASA_PROTEGIDA = 0.6;  // cuenta como protegida si el riesgo baja al menos a esta parte del que tenía
export const COMIDA_MARGEN = 4;     // lo que piden por encima de lo que se come en el desastre

// La confianza va de -2 a 2 y empieza en 0.
export const CONFIANZA = {cumplido:1, cumplidoGolpe:1, sorpresa:1, roto:-2, rotoGolpe:-2, no:0, negadoGolpe:0};

// Lo que pesa en la partida (medido con tools/vecinos.mjs). Decir que no a la cara no cuesta nada.
export const PALABRA = {
  moral: {cumplido:3, cumplidoGolpe:3, sorpresa:1, roto:-6, rotoGolpe:-6},
  rinde: 1, rindeDinero: 5   // de más con quien confía en ti (2), de menos con quien está dolido (menos de 0)
};

// La vida que se ve en el mapa.
export const VIDA = {
  plazaMoral: 45,       // con menos, nadie sale a la plaza
  banderinesMoral: 70   // con esta o más, además, hay banderines
};
