// La versión del juego y lo que cambia en cada una (lo que ve quien juega al abrir una versión nueva).
// «+ » añadido, «~ » cambiado, «- » quitado; [] si no hay nada que contar. Al cerrar una versión se cambian
// VERSION, su entrada aquí y version.json (lo comprueba tests/avisos.test.mjs).
export const VERSION = '15';

export const NOVEDADES = {
  '15': [
    '+ El contrafuerte enseña en el mapa y en la ficha cuántos golpes le quedan.',
    '+ Al abrir una versión nueva, aquí verás lo que ha cambiado.',
    '~ Los heridos que trabajan con la enfermera van a su tarea en el mapa.',
    '~ Si el jefe del pueblo rompe un dique o una escollera, el parte lo cuenta bien.'
  ]
};
