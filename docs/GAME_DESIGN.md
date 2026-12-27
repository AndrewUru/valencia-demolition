# Diseño del juego

La partida comienza directamente en una zona industrial evacuada. El objetivo es alcanzar un 100 % de demolición. El porcentaje cuenta las piezas originales desprendidas, sin contar otra vez las partículas ni los fragmentos. Los restos pueden seguir asentándose después del último golpe.

## Decisiones

- Ambas máquinas se conducen con W/S y A/D dentro del recinto del objetivo activo. La grúa ya no avanza sola al despejar un tramo. G solicita una colocación y apuntado opcionales, que se cancelan al tomar el mando manual o encontrar un obstáculo.
- Un golpe combina un breve retroceso, un impulso y la recuperación de la bola. El jugador puede girar y recoger cable por separado.
- Si un golpe no cambia el porcentaje, se ofrece ayuda para apuntar. El movimiento manual cancela esa ayuda y el jugador conserva el control del lanzamiento.
- Las ventanas se rompen en esquirlas visuales de vida corta. Los paneles de ladrillo próximos al impacto pueden dejar varios fragmentos físicos. Los forjados mantienen volumen y masa.
- El botón de reconstrucción restaura el edificio y las dos máquinas. Conserva las preferencias de sonido y velocidad.
- El escenario está delimitado y no incluye personas. Las conexiones, masas y umbrales son valores ficticios para entretenimiento.

## Exploración del sector

El plano funciona como pausa táctica. La cámara aérea mira al norte con una inclinación fija. La grúa, el edificio y los escombros se ven tal como estaban al abrir el mapa. El indicador central señala la única obra jugable y muestra el porcentaje real de la partida. El plano 2D distingue la obra en amarillo, las vías en gris y los carriles bici en verde azulado. Se puede volver a la misma cámara sin perder velocidad, posición de la bola ni progreso. Las teclas de maquinaria quedan inactivas durante la exploración.

## Maquinaria

La bola permite alcanzar las plantas altas. La excavadora puede retirar paños bajos y mover restos físicos con el cazo y las orugas. El contador del edificio sigue basándose en las piezas originales desprendidas. Mover un escombro de un lado al otro no añade porcentaje. Los mandos manuales de las articulaciones tienen prioridad sobre la maniobra automática.

La cámara exterior sigue la torreta. Desde cabina, arrastrar permite mirar alrededor sin girar el brazo. El botón Alinear recupera una postura conocida. El mapa y la pausa liberan las órdenes de conducción y silencian el motor. Al reconstruir permanece seleccionada la herramienta actual.

La conducción tiene aceleración y frenada simuladas. El chasis se mantiene nivelado sobre el plano y la base respeta los límites de la parcela y los elementos en pie de la planta baja. El juego admite que la pluma atraviese partes del escenario al maniobrar. Las máquinas inactivas se retiran de la escena. El sonido del motor y el circuito hidráulico se sintetizan con Web Audio.
