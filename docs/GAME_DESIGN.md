# Diseño del juego

La partida transcurre en una València evacuada. El objetivo es alcanzar el 100 % de demolición en cada monumento. El porcentaje cuenta las piezas originales desprendidas, sin contar otra vez las partículas ni los fragmentos. Los restos pueden seguir asentándose después del último golpe.

## Decisiones

- Ambas máquinas se conducen con W/S y A/D. La grúa ya no avanza sola al despejar un tramo. G solicita una colocación y apuntado opcionales, que se cancelan al tomar el mando manual o encontrar un obstáculo.
- Un golpe combina un breve retroceso, un impulso y la recuperación de la bola. El jugador puede girar y recoger cable por separado.
- Si un golpe no cambia el porcentaje, se ofrece ayuda para apuntar. El movimiento manual cancela esa ayuda y el jugador conserva el control del lanzamiento.
- Las ventanas se rompen en esquirlas visuales de vida corta. Los paneles de ladrillo próximos al impacto pueden dejar varios fragmentos físicos. Los forjados mantienen volumen y masa.
- El botón de reconstrucción restaura el monumento más cercano. Conserva las preferencias de sonido y velocidad.
- No hay personas en la ciudad. Las conexiones, masas y umbrales son valores ficticios para entretenimiento.

## Modo historia

- Las reglas viven en `src/story`: `script.ts` es el guion, `career.ts` el dinero y las misiones, sin saber nada de la pantalla.
- El juego se detiene mientras alguien habla o con el móvil abierto. El reloj de una entrega empieza al terminar la conversación.
- El tiempo de cada entrega sale de la ruta real desde donde está el jugador. Un conductor simulado que respeta los semáforos llega con al menos un cuarto del tiempo de sobra.
- «Reintentar» vuelve al último punto alcanzado de la misión, con la misma búsqueda si la había.
- El patinete cabe por cualquier sitio y sale rebotado de los coches. Los golpes estropean los pedidos frágiles y no hay heridos.
- En la historia no hay viaje rápido, trenes ni maquinaria. El modo libre no cambia: en él las patrullas son tráfico y no persiguen a nadie.

## Moverse por la ciudad

Un solo mundo, sin misiones cerradas. Se empieza en cualquier monumento y se va a otro conduciendo, volando o con el viaje rápido, que solo sirve para el destino marcado. La marcha rápida acorta los trayectos: el tanque tarda algo más de dos minutos del Hemisfèric a la plaça de l'Ajuntament. El panel muestra el monumento más cercano y el total de la ciudad.

Los edificios corrientes son obstáculos y no objetivos. Hacerlos destructibles exigiría otro reparto de la física. Lejos de los monumentos, la cámara de la grúa se acerca y se coloca detrás; si un edificio tapa la máquina, sube hasta verla.

El mapa detiene la partida y conserva velocidad, bola y progreso al volver.

## Maquinaria

La bola permite alcanzar las plantas altas. La excavadora puede retirar paños bajos y mover restos físicos con el cazo y las orugas. El contador del edificio sigue basándose en las piezas originales desprendidas. Mover un escombro de un lado al otro no añade porcentaje. Los mandos manuales de las articulaciones tienen prioridad sobre la maniobra automática.

La cámara exterior sigue la torreta. Desde cabina, arrastrar permite mirar alrededor sin girar el brazo. El botón Alinear recupera una postura conocida. El mapa y la pausa liberan las órdenes de conducción y silencian el motor. Al reconstruir permanece seleccionada la herramienta actual.

La conducción tiene aceleración y frenada simuladas. El chasis se mantiene nivelado sobre el plano y la base respeta los edificios y los elementos en pie de la planta baja. El juego admite que la pluma atraviese partes del escenario al maniobrar. Las máquinas inactivas se retiran de la escena. El sonido del motor y el circuito hidráulico se sintetizan con Web Audio.

## Conducción y tráfico

El objetivo es convertir la ciudad en un mundo de servicios y emergencias en el que la demolición sea una actividad más. El primer paso es conducir: un turismo, 24 vehículos de ocho tipos alrededor del jugador en cualquier punto de la ciudad y dos rutas desde la plaça de Santa Mònica, una de 4,7 km hasta la Ciutat de les Arts y otra de 1,6 km hasta el cauce. El turismo alcanza unos 130 km/h, gira menos cuanto más corre y no derriba nada. Un golpe fuerte deja al otro coche fuera de su carril, abollado y con humo, según el peso de cada uno; las máquinas pesadas los apartan y las explosiones los lanzan. No hay daños al jugador ni peatones.

El jardín del Túria es un segundo nivel de la ciudad. El turismo, el tanque y la torreta bajan por 12 rampas, marcadas con flechas claras en el mapa, y pasan bajo los puentes. Los pretiles impiden caer. Abajo no hay tráfico ni ruta marcada.
