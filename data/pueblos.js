// Los pueblos: mapa de 7 × 8 casillas (una letra por casilla, ver data/casillas.js),
// casillas del río de arriba abajo, multiplicador de riadas, pesos de cada desastre y
// condición para desbloquearlo (ver cumple() en js/progreso.js).
// peligro (T-12): la dificultad del pueblo. Multiplica riadas, temporales, aludes y deslizamientos y
// suma rayos a las tormentas y focos a los incendios (data/balance.js). Se ajusta con el simulador.
// mod (v18): lo que hace más fuerte el peligro propio del pueblo, con las mismas piezas que los jefes (data/jefes.js):
// dosCasillas (el agua llega a veces una casilla más lejos), alud (× probabilidad de que baje cada alud) y muroCede
// (probabilidad de que el alud pase cada muro o bosque). v19: tresCasillas (y a veces otra más) y alcanzaDos (el alud
// llega a veces a un segundo edificio), con algo menos de tormentas, para que en la costa mande el mar y en la montaña la nieve.
// Nombre, tipo y descripción: i18n/es.json, «pueblos».
export const TOWNS = {
  villarrio:{color:'#4E7A4F',
    map:["BBBLLPP","BBLLPPP","BLPCCPR","PPCACRR","PCCCRRP","PPCRRPG","PPRRPPG","PRRPPPP"],
    river:[20,27,26,33,32,39,38,45,44,51,50], riadaMult:1, peligro:8.5, mod:{dosCasillas:0.5},
    pool:{riada:3,incendio:3,tormenta:3,sequia:2,ola:2,plaga:2}, unlock:null},
  arrieta:{color:'#2A62A0',
    map:["LLBBRBB","LBBPRPP","BCCCRCP","PCACRCG","PCCPRPG","PPCPRCP","MCCPRCM","MMMMMMM"],
    river:[4,11,18,25,32,39,46], riadaMult:0.8, peligro:5, mod:{dosCasillas:0.8, tresCasillas:0.35},
    pool:{temporal:5,tormenta:2,riada:2,incendio:2,ola:2,plaga:1},
    unlock:{tipo:'victorias', pueblo:'villarrio', n:1}},
  altuzarra:{color:'#5E6E7E',
    map:["SSSLSSL","LSLLLSL","BLBBRBB","PCCARCP","PCCPRCG","BPPRPPG","BPRPPPP","PRPPPPB"],
    river:[18,25,32,38,44,50], riadaMult:0.9, peligro:6.5, mod:{alud:1.6, muroCede:0.4, alcanzaDos:0.5},
    pool:{alud:5,tormenta:2,incendio:2,riada:2,sequia:1,plaga:1},
    unlock:{tipo:'alcance', pueblo:'arrieta', n:5}},
  errekalde:{color:'#1F4F85',
    map:["BBPRRPL","BPCRRCL","PCCRRCC","PCARRCP","GPCRRCP","GPPRRPB","PPCRRCB","PPPRRMM"],
    river:[3,4,10,11,17,18,24,25,31,32,38,39,45,46,52,53], riadaMult:0.85, peligro:6.5,
    pool:{riada:5,temporal:2,tormenta:3,ola:2,plaga:1,incendio:1},
    unlock:{tipo:'victorias', pueblo:'altuzarra', n:1}}
};
