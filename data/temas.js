// Temas (pieles) del juego (T-15): cambian sólo el aspecto, nunca una regla ni un número.
// Los colores de la interfaz viven en css/estilos.css (body[data-tema="…"]); aquí van el orden, si
// es principal o cómo se desbloquea (ver cumple() en js/progreso.js), las fuentes que hay que cargar,
// la muestra de color del menú y el color de fondo detrás del tablero 3D.
// Nombre, descripción y condición de desbloqueo: i18n/es.json, «temas».
//
// Regla (T-16, decidida con Iñigo el 29-11): el tema viste lo de fuera del tablero (fondo, marco,
// botones, tarjetas, letras). El tablero (suelo, agua, casas, árboles, luz) y los ambientes de los
// desastres se ven igual en todos los temas, para que el mapa siempre se lea igual.
// escena.fondo (opcional): el color del cielo detrás del tablero en la preparación (y de su niebla).

export const TEMA_POR_DEFECTO = 'papel';
export const TEMA_OSCURO = 'noche';

export const TEMAS = [
  // ---------- principales ----------
  {id: 'papel', principal: true, muestra: ['#F3ECDD', '#23262B', '#A3C273'],
    fuentes: 'family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700',
    escena: {}},
  {id: 'diorama', principal: true, muestra: ['#CFE6F0', '#E8684A', '#BADC9C'],
    fuentes: 'family=Baloo+2:wght@600;700;800&family=Nunito:wght@500;600;700;800',
    escena: {fondo: 0xCFE6F0}},
  {id: 'mesa', principal: true, muestra: ['#BDE7F7', '#5DBB4A', '#FFD23F'],
    fuentes: 'family=Lilita+One&family=Nunito:wght@600;700;800',
    escena: {fondo: 0xBDE7F7}},
  {id: 'noche', principal: true, oscuro: true, muestra: ['#10141B', '#F2B544', '#4B6246'],
    fuentes: 'family=Barlow+Condensed:wght@500;600;700&family=Inter:wght@400;500;600;700',
    escena: {fondo: 0x1A2231}},

  // ---------- para desbloquear ----------
  {id: 'protocolo', unlock: {tipo: 'victoriasAlcalde', alcalde: 'ingeniera', n: 1}, oscuro: true, muestra: ['#111518', '#FF7A1A', '#4D5B49'],
    fuentes: 'family=JetBrains+Mono:wght@400;600;700&family=Inter+Tight:wght@400;600;700',
    escena: {fondo: 0x0C1013}},
  {id: 'cuaderno', unlock: {tipo: 'victoriasAlcalde', alcalde: 'agricultor', n: 1}, muestra: ['#FDFBF4', '#1F3F8F', '#D9534F'],
    fuentes: 'family=Kalam:wght@400;700&family=Crimson+Pro:ital,wght@0,400;0,600;1,400',
    escena: {fondo: 0xFDFBF4}},
  {id: 'carta', unlock: {tipo: 'victoriasAlcalde', alcalde: 'meteorologa', n: 1}, muestra: ['#E4D3AC', '#3B2A18', '#9E2B1E'],
    fuentes: 'family=IM+Fell+English+SC&family=EB+Garamond:ital,wght@0,400;0,600;1,400',
    escena: {fondo: 0xE4D3AC}},
  // Dos periódicos (T-16, 29-11): Boletín es el periódico viejo; Última hora, la edición de emergencia.
  {id: 'boletin', unlock: {tipo: 'victoriasAlcalde', alcalde: 'enfermera', n: 1}, muestra: ['#EADFC2', '#1C1914', '#A3271C'],
    fuentes: 'family=Playfair+Display:wght@700;900&family=Source+Serif+4:ital,wght@0,400;0,600;1,400&family=Oswald:wght@500;600',
    escena: {fondo: 0xE3D7B8}},
  {id: 'ultimahora', unlock: {tipo: 'victoriasAlcalde', alcalde: 'tesorero', n: 1}, muestra: ['#FAFAF7', '#D0021B', '#111111'],
    fuentes: 'family=Anton&family=Archivo:wght@400;600;800',
    escena: {fondo: 0xF1F1EE}},
  {id: 'comic', unlock: {tipo: 'victorias', pueblo: 'errekalde', n: 1}, muestra: ['#FFE45C', '#E63946', '#2F9BEA'],
    fuentes: 'family=Bangers&family=Comic+Neue:wght@400;700',
    escena: {fondo: 0x8ED6F5}},
  {id: 'nordico', unlock: {tipo: 'retoOro', n: 1}, muestra: ['#F3F5F6', '#1E2A33', '#B5452F'],
    fuentes: 'family=Manrope:wght@300;500;700',
    escena: {fondo: 0xE6ECEF}}
];
