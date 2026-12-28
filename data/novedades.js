// La versión del juego y lo que cambia en cada una (lo que ve quien juega al abrir una versión nueva).
// «+ » añadido, «~ » cambiado, «- » quitado; [] si no hay nada que contar. Al cerrar una versión se cambian
// VERSION, su entrada aquí y version.json (lo comprueba tests/avisos.test.mjs).
export const VERSION = '18';

export const NOVEDADES = {
  '18': [
    '~ El parte ya no se puede adivinar: puede cambiar de favorito y equivocarse igual, y lo que dice es lo que acierta.',
    '~ El observatorio es muy barato y, si el parte acierta, avisa al pueblo: se marcha menos gente.',
    '+ Encarga piedra a la comarca con el dinero que te sobre, desde el ayuntamiento.',
    '~ Sequías, olas y plagas ya no son un descanso, y curar a los heridos cuesta dinero.',
    '~ Cada pueblo tiene más peligro propio, y la ladera pesa menos.',
    '~ La meteoróloga: su sondeo deja a mitad de precio las obras de ese turno.',
    '~ Radar, silos, aljibe, evacuación rápida, mercado fijo y otras mejoras, repasadas.'
  ],
  '17': [
    '~ El mapa de riesgo ya acierta: antes exageraba mucho los incendios y las riadas bajo la ladera.',
    '~ La ladera ya no engaña: su número es el desgaste, y el aviso y la ficha dicen la probabilidad real de que se deslice.',
    '+ El mínimo de vecinos está siempre a la vista, y la casa dice cuántos se marchan si se daña.',
    '+ Antes de empezar otra temporada, el juego pregunta si tienes una a medias.',
    '~ Reto diario: sólo cuenta el primer intento del día; los demás son para practicar.'
  ],
  '16': [
    '+ Regalo inicial: al empezar eliges 1 de 3, y uno vale más pero tiene un precio.',
    '+ Tratos: a veces te ofrecen un reto en un desastre más fuerte. Si lo cumples, ganas una mejora rara.',
    '+ 8 mejoras raras que sólo se consiguen con tratos.'
  ],
  '15': [
    '+ El contrafuerte enseña en el mapa y en la ficha cuántos golpes le quedan.',
    '+ Al abrir una versión nueva, aquí verás lo que ha cambiado.',
    '~ Los heridos que trabajan con la enfermera van a su tarea en el mapa.',
    '~ Si el jefe del pueblo rompe un dique o una escollera, el parte lo cuenta bien.'
  ]
};
