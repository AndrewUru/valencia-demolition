# Plan de desarrollo

La siguiente prioridad es la misión de la Ciudad de las Artes y las Ciencias, incluidos los puentes. Su alcance y dependencias están en [Misión: Ciudad de las Artes y las Ciencias](MISION_CIUDAD_ARTES.md). Los hitos existentes siguen reflejando el estado del prototipo de Vara de Quart.

| Hito | Alcance | Estado |
| --- | --- | --- |
| 1 | Edificio de cuatro plantas, bola, física y HUD | Publicado en Vercel y probado por el jugador |
| 2 | Importación de OSM fuera de partida, atribución, GeoJSON y primer sector de 500 × 500 m | Implementado con plano y vista aérea. Pendiente de prueba en GPU |
| 3 | Excavadora, conducción, hidráulica y cámaras | Implementado y probado en simulación. Pendiente de validación en GPU |
| 4 | Iluminación avanzada, efectos y repeticiones | Pendiente |
| 5 | Contratos, garaje, economía y partidas | Pendiente |
| 6 | Distritos, mapa y carga por sectores | Pendiente |
| 7 | Editor y herramientas de juego libre | Pendiente |
| 8 | Compatibilidad, mandos, ajuste de calidad y publicación | Pendiente |

## Validación del primer hito

- [x] Compilación estricta, entrega web y HTML autónomo.
- [x] Derrumbe parcial y completo, acumulación de restos, guía y retorno de la bola.
- [x] Pruebas de lógica y sesenta ciclos de reconstrucción del mundo físico.
- [x] Verificación geométrica del encuadre en seis resoluciones y vistas de referencia por CPU.
- [ ] Contraste final en navegador con WebGL 2, audio, HUD, sombras, memoria de vídeo y FPS.
- [ ] Prueba táctil en un dispositivo real.

## Validación del segundo hito

- [x] Importación local reproducible, proyección métrica, calles y extrusión de 56 contornos.
- [x] Plano sin conexión con atribución y botón de descarga del sector derivado.
- [x] Selección de cámara aérea y pausa de la simulación durante la exploración.
- [x] Controles de mapa, alineación de etiquetas, retorno al juego y desmontaje del mundo físico.
- [x] Compilación y vistas de referencia por CPU antes y después del primer golpe.
- [ ] Comprobación en GPU real de ambas vistas y medición de tiempos de cuadro.
- [ ] Validación de gestos con dos dedos en dispositivos físicos.

## Validación del tercer hito

- [x] Conducción con inercia, orugas animadas y giro independiente de torreta.
- [x] Pluma, brazo, cazo con contactos y cuatro actuadores visuales.
- [x] Modo manual y ciclo de excavación, cambio de herramienta, mapa y pausa.
- [x] Cámaras de cabina y seguimiento con encuadre comprobado en cuatro formatos.
- [x] Desplazamiento de un bloque libre y demolición completa combinando ambas máquinas.
- [x] Compilación, 30 pruebas y 60 reconstrucciones del mundo.
- [ ] Validación de sonido, rendimiento WebGL 2 y gestos en dispositivos físicos.

## Siguiente hito

El siguiente trabajo es delimitar y documentar el complejo, reunir geometría y medidas verificables y adaptar el juego a una misión con múltiples estructuras y puentes. La iluminación avanzada y las repeticiones quedan para después de esta misión.
