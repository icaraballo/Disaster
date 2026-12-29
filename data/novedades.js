// La versión del juego y lo que cambia en cada una (lo que ve quien juega al abrir una versión nueva).
// «+ » añadido, «~ » cambiado, «- » quitado; [] si no hay nada que contar. Al cerrar una versión se cambian
// VERSION, su entrada aquí y version.json (lo comprueba tests/avisos.test.mjs).
export const VERSION = '22';

export const NOVEDADES = {
  '22': [
    '~ Al elegir una obra, la lista se queda donde estaba y se ve cuál has elegido, también al volver.',
    '~ Aspecto: cada tema tiene su botón «Usar este tema», y el que eliges se ve aunque el móvil esté en modo oscuro.',
    '~ El aviso de la ladera dice la probabilidad de que se deslice, no su desgaste.'
  ],
  '21': [
    '+ Página de Privacidad, junto a la versión: qué guarda el juego (sólo en tu dispositivo) y qué no hace.'
  ],
  '20': [
    '+ Los vecinos llaman a tu puerta: te piden cosas, se acuerdan de si cumples y, a la segunda que fallas, se van. En cada pueblo son distintos.',
    '+ El pueblo se ve vivo: luces, humo y gente en la plaza según el ánimo, y anochece en el último turno.',
    '+ Al acabar la temporada, la crónica de lo que pasó y qué fue de cada vecino.',
    '~ Con una obra elegida ya no se puede terminar el turno sin querer, y las casillas donde se puede construir se ven bien, también en el río.',
    '~ Cada turno dice cuál es y si es el último, y por qué tienes menos de los normales.',
    '~ Vecinos, moral, comida y ladera van en un desplegable; lo que está en peligro se ve siempre.'
  ],
  '19': [
    '~ Tres jefes más duros: el Verano negro extiende más el fuego, el Mar de fondo desborda también el río y el gran alud alcanza dos edificios por columna.',
    '~ Arrieta: más temporales, y el mar a veces entra más adentro. Altuzarra: más aludes, que a veces no se paran en el primer edificio.',
    '~ El tesorero: con Paz social, recaudar baja la mitad de moral y cada preparación empieza con algo más.',
    '+ El tesorero, con Mercado fijo, puede pagar una verbena en cada preparación desde el ayuntamiento.'
  ],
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
