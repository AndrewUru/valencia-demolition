# Rendimiento y validación

## Aligerado · 30 de diciembre de 2026

Medido con el patinete en el carrer de Russafa, en vertical (393 × 780), contando sin sombras. Son triángulos y llamadas, no FPS: la gráfica de este servidor es simulada.

| Calidad | Antes | Después |
| --- | --- | --- |
| Baja | 720 214 triángulos, 257 llamadas | 189 773 y 105 |
| Media | 807 566 triángulos, 263 llamadas | unos 267 000 y 135 |

- Lo que más pesaba estaba tapado por edificios: monumentos, la plaza de l'Ajuntament y trenes. En lugares abiertos la mejora es menor.
- La carrocería subdividida se usa solo en los coches abollados. Balcones y farolas tienen menos caras.
- El dibujo previo a la partida usa el mismo camino que el juego, así que se compilan menos programas gráficos: de 187 a 137 en Baja y de 236 a 177 en Media.
- En pantallas táctiles la calidad automática empieza en Baja y sube si sobra velocidad.

## Hojas, balcones y carrocerías · 30 de diciembre de 2026

- Alcance alrededor del jugador: en Media, balcones a 65 m y hojas a 60 m; en Alta, 120 y 110 m; en Baja, nada. Son seis mallas instanciadas en total, con topes de 2600 balcones y 260 copas.
- Los FPS en una gráfica real siguen sin medirse.
- Corregido un fallo anterior: escaparates y ventanas de cerca se llenaban de puntos porque el número de cada edificio perdía precisión al interpolarse.

## Luz, acabado y calidad · 30 de diciembre de 2026

- Revisado con capturas en Chrome con dibujado por software, a varias horas y en las tres calidades. **No hay medidas de FPS en una gráfica real**: faltan en el equipo del usuario.
- Coste añadido por diseño. En todas: tres llamadas de dibujo para las farolas, cinco para faros y pilotos y un foco. En Media, además, una textura intermedia y once pasadas a pantalla completa, diez de ellas a media resolución o menos. En Alta, una más a media resolución con diez muestras por píxel.
- Baja usa menos píxeles y sombras más pequeñas que la versión anterior.

## Vehículos, semáforos y daños · 30 de diciembre de 2026

- Suite completa: 183/183, seis de ellas nuevas. TypeScript, Vite y el HTML autónomo compilan.
- Barrido de 137 zonas con 30 vehículos durante 60 s. Versión anterior: 11 contactos, 25,3 km/h de media y 0,031 ms por paso. Esta, con semáforos: 19 contactos, 24,1 km/h y 0,046 ms, y ninguna zona por debajo de 9 km/h. Los contactos se repiten en nudos como (-2425, -1093), (-3264, 2986) y (-454, -1766), ya conflictivos antes, y varios de los nuevos son de autobuses y camiones.
- Ocho trayectos de Serrans a la Ciutat de les Arts con el conductor de las pruebas, que no cede el paso: había algún choque en 5 con la versión anterior y en 2 con esta.
- De 431 accesos con semáforo, 429 tienen sitio para el poste. Los otros dos funcionan sin poste a la vista.
- Se revisaron capturas del juego en Chrome con dibujado por software. No sirven para medir FPS: falta hacerlo en un equipo con gráfica, sobre todo con 24 vehículos en lugar de 8.

## Cubiertas PNOA · 29 de diciembre de 2026

- 21 394 mediciones y un atlas JPEG compartido de 2048 × 2048 (1 239 218 bytes). La textura añade aproximadamente 16 MiB de memoria gráfica base, sin mipmaps. Las coordenadas de cubierta usan dos enteros normalizados de 16 bits por vértice. No se añaden mallas, llamadas de dibujo ni triángulos.
- La carga utiliza datos incorporados al paquete y funciona sin conexión. Hasta cargar la imagen se muestra el color medido, evitando cubiertas negras. Las fachadas no reciben coordenadas del atlas.
- Pasan las 22 pruebas de cubiertas, ciudad, detalle viario, controles e inicio, y dos pruebas de Python de proyección y filtrado de muestras. La reconstrucción completa desde caché sin red produce un archivo idéntico. TypeScript, Vite y el HTML autónomo compilan; esta muestra ocupa 9 777 430 bytes.
- Se inspeccionaron recortes de ortofoto, colores medidos y patrones reducidos. Falta validar la iluminación del material y medir FPS y memoria real de GPU en una partida; estos controles de datos y de geometría no sustituyen esa medición.

## Aceras y detalle viario de Serrans · 29 de diciembre de 2026

- Piloto visual limitado a 650 m alrededor de Serrans: 34 mallas en celdas de 180 m, de las que 21 están visibles desde el inicio del turismo. La geometría completa añade 35 027 triángulos y aproximadamente 2 MB de atributos. Las cifras no incluyen las pasadas de sombras ni el resto de la escena.
- Preparar el detalle tarda unos 0,4 s en una muestra de Node. Los índices espaciales y los arrays temporales se liberan tras construir las mallas. No hay cuerpos físicos adicionales ni trabajo de generación por fotograma.
- Pasan las 12 pruebas de ciudad y detalle viario, además de TypeScript, Vite y el empaquetado autónomo. Se inspeccionó una proyección en planta del entorno de Santa Mònica y Guadalaviar; no sustituye la revisión de materiales en WebGL. El acceso al navegador no estaba disponible y no se ha medido el cambio de FPS en GPU.

El juego usa instancias, un máximo de 68 fragmentos físicos adicionales por simulación, 440 partículas visuales y una densidad de renderizado máxima de 1,5. Cada monumento tiene su mundo físico: avanza el activo, más los dañados o abandonados en los últimos doce segundos. La ciudad no crea cuerpos físicos. Los apartados siguientes son históricos: las cifras corresponden a la versión de cada fecha, incluido el primer escenario, ya retirado.

## Pruebas del prototipo

- Node 24.15.0 en Windows. Las once pruebas de `npm test` pasaron con Rapier 0.21 y Three.js 0.188. Incluyen dos partidas completas, una manual y otra con ayuda para apuntar.
- `npm run test:memory` crea el escenario, golpea, avanza cien pasos y libera la simulación sesenta veces. La muestra tras el ciclo 20 registró 16 994 032 bytes de heap y 16 408 806 bytes de memoria externa. En el ciclo 60 fueron 17 148 184 y 16 408 846 bytes. Los ArrayBuffer se mantuvieron en 31 871 bytes. El ensayo no detectó crecimiento sostenido de varios MiB.
- La proyección de las piezas y la grúa se comprobó en 1366 × 768, 1024 × 768, 844 × 390, 390 × 844, 360 × 780 y 720 × 900. Se inspeccionaron vistas por CPU de la geometría antes y después del derrumbe. Las luces, los materiales y las partículas en WebGL pueden diferir de esas vistas.
- El paquete principal supera el umbral de aviso de Vite por el módulo WebAssembly integrado. El archivo autónomo ocupa aproximadamente 5 MB.
- El navegador de pruebas agotó el tiempo de conexión al servidor local y bloqueó la apertura directa de archivos. Quedan por medir los FPS y la memoria de GPU. Los objetivos de 60 FPS en gama media y 30 FPS en equipos modestos requieren pruebas en hardware representativo.

## Revisión en navegador

Abre el HTML autónomo, pulsa F3 y comprueba los contadores de geometrías, texturas, cuerpos y partículas. Golpea, espera la caída y pulsa R. Repite al menos diez veces. Compara los recuentos en el mismo estado tras el calentamiento de la GPU. Los contadores del motor orientan la revisión, pero una prueba corta no descarta fugas a largo plazo.

## Segundo hito · 0.2.0

- Node 24.24.0, Linux. Se superaron las 20 pruebas. Incluyen 12 ciclos de entrada y salida de la vista del sector con controles simulados, comprobación de la alineación con la cámara ortográfica y prueba del plano sin WebGL.
- En la prueba de 60 ciclos de reconstrucción, el heap pasó de 17 721 376 bytes en el ciclo 20 a 17 881 336 en el 60. La memoria externa pasó de 17 192 848 a 17 192 888 bytes. Los ArrayBuffer se mantuvieron en 146 883 bytes. La prueba cubre el mundo de Rapier y sus estructuras, sin medir la memoria de vídeo.
- Se revisaron las posiciones de las mallas y el encuadre mediante proyección por CPU. El primer golpe alcanzó el 5 % después de cien pasos. Falta medir el rendimiento en GPU y validar las sombras, la interacción táctil y el contraste del HUD en el navegador de juego.
- El mapa usa una textura de suelo de 2048 × 2048 píxeles. La vista plana genera un lienzo del mismo tamaño bajo demanda. El paquete JavaScript ocupa 1,82 MB comprimido con gzip e incluye Rapier. Vite mantiene el aviso de tamaño de paquete.

## Tercer hito · 0.3.0

- Validación local con Node 24.24.0 en Linux. Se superaron las 30 pruebas. Una partida empezó con la excavadora y finalizó al 100 % con la grúa. Se comprobaron los movimientos de las orugas, las restricciones de la parcela, 25 cambios de ida y vuelta, un bloque suelto aislado, la alineación entre geometría y colisionadores y las cámaras en cuatro resoluciones.
- Se ejecutaron 60 ciclos de creación, impacto, cambio de máquina y liberación de Rapier. Entre los ciclos 20 y 60, el heap pasó de 18 044 792 a 18 239 896 bytes, la memoria externa de 17 192 848 a 17 192 888 bytes y los ArrayBuffer se mantuvieron en 146 883 bytes. El ensayo no mide memoria gráfica.
- Se inspeccionaron proyecciones por CPU de la cabina, el exterior y el primer ciclo. La prueba del bucle utilizó eventos y renderizador de prueba. Quedan pendientes el contraste en GPU, el audio real y los gestos en un móvil físico.
- Vite informa del tamaño del paquete. El archivo principal pesa aproximadamente 1,84 MB con gzip, incluyendo Rapier. El HTML autónomo ocupa 5,17 MB.

## Museu y selector de escenarios · revisión del 27 de diciembre de 2026

- Node 24.15.0 en Windows: `npm test` pasa 61/61 pruebas; `npm run build` pasa la comprobación de TypeScript, Vite y el empaquetado autónomo. El HTML autónomo ocupa 5 285 124 bytes. Se mantiene el aviso de Vite por el tamaño del paquete que incluye Rapier.
- Museu: 188 piezas físicas, dentro de un límite de 200 comprobado por prueba. Las piezas y sus detalles comparten 28 grupos de instancias, más la malla de fragmentos. Esta cifra describe la escena de Three.js, no las llamadas finales de GPU con sombras y transparencias.
- Las geometrías repetidas se comparten dentro del lote de cada edificio, manteniendo transformaciones y daño independientes. También reduce los grupos de Montolivet. No se ha utilizado `BatchedMesh`.
- `npm run test:memory` cubría el escenario inicial y los cuatro objetivos del complejo: 60 ciclos por escenario, 300 mundos. Entre las muestras 20 y 60, el heap pasó de 19 430 992 a 10 738 160 bytes y la memoria externa de 16 802 022 a 16 987 052 bytes. Los ArrayBuffer se mantuvieron en 31 871 bytes. No se detectó crecimiento sostenido de varios MiB. Se fuerza un impacto en los ensayos de ciclo de vida de los escenarios grandes; las partidas completas con contactos reales se comprueban por separado en los tests de cada edificio.
- La prueba de grúa completa alcanza el 100 % del Museu y la excavadora llega conduciendo a la arquería sur y causa daño con el cazo. Las pruebas de cambio de pluma comprueban que las variantes se reutilizan tras múltiples visitas.
- Se revisaron proyecciones por CPU de las fachadas. El acceso al navegador falló tanto por la conexión de ventanas nativas como por el servicio de navegador; la inspección de materiales, sombras, selector de entrada y controles reales en WebGL sigue pendiente. La memoria de GPU no está medida.
- No se declara una cifra nueva de FPS ni una mejora de velocidad. Las lecturas anteriores de 25 FPS en Hemisfèric y 49 en Montolivet se hicieron con otros programas abiertos. Se solicitó al usuario repetir con F3 y el resto cerrado. Si baja de 40 FPS, optimizar antes de añadir otro edificio. Sigue pendiente medir el parón de carga.

## Palau · revisión del 27 de diciembre de 2026

- 206 piezas, con un límite de 215 comprobado por prueba. Casi ninguna repite geometría, así que comparte menos instancias que el Museu.
- Chrome sin pantalla en el equipo del usuario (gráfica Vega 8), ventana de 1350 × 675: 60 FPS al cargar Palau, Museu y Hemisfèric. Con los primeros escombros del Palau, 42 FPS. No se ha medido el final de la demolición.

## Àgora · revisión del 27 de diciembre de 2026

- 179 piezas, con un límite de 190 comprobado por prueba.
- Mismo equipo y navegador, servidor de desarrollo: 51-53 FPS al cargar y 29-33 FPS tras los dos primeros golpes. No se ha medido el final de la demolición.
- Comparación de las versiones compiladas con y sin l'Àgora, vista inicial del Palau: 60 FPS en ambas.

## Jardines, agua y árboles · revisión del 27 de diciembre de 2026

- Un solo dibujo para todo el suelo, otro para el agua y árboles agrupados en celdas de 130 m, con formas sencillas a partir de 190 m.
- Los volúmenes se dibujan antes que el suelo y el cielo, para no sombrear lo que queda oculto. El grano de suelo y hojas sale de una textura generada de 256 px.
- Vista inicial de l'Àgora, versiones compiladas alternadas en el mismo equipo, con otros programas abiertos: 44-49 FPS antes y 33-45 después; en otra tanda, 36-38 y 25-38. Hemisfèric: 49-51 y 45-47. Montolivet, rodeado de arbolado: 60 y 42-44. Las lecturas oscilan con la carga del equipo.

## Museu detallado y arsenal · revisión del 27 de diciembre de 2026

- Museu: 374 piezas, con un límite de 380 comprobado por prueba, y como máximo 75 grupos de instancias. La grúa guiada llega al 100 % en unos 817 s de juego; con la onda de 8 m de los demás objetivos eran 957, por eso usa 12.
- Chrome sin pantalla en el equipo del usuario, servidor de desarrollo, vista inicial del Museu: 47-54 FPS con la grúa; 38-42 con el tanque. Durante explosiones se han visto lecturas de 12 a 23. Son muestras cortas y muy sensibles a otros programas que usen la gráfica.
- Con las máquinas de combate las sombras se renuevan uno de cada cinco fotogramas. `Building.sync` solo reescribe las piezas que cambian.
- `npm test`: 88/88. El HTML autónomo ocupa 5 723 193 bytes.

## Ciudad abierta · revisión del 28 de diciembre de 2026

- 101/101 pruebas. Incluyen un trayecto conducido del Hemisfèric a la plaça de l'Ajuntament sin saltos (135 s de juego) y la demolición completa con grúa de seis monumentos. En Mestalla y Nou Mestalla se probó una partida de 12 minutos de juego, que llegó al 60 % y al 43 %, sin terminarla.
- `npm run test:memory`: 600 mundos. Entre los ciclos 20 y 60 el heap pasó de 17,8 a 12,7 MB y la memoria externa se mantuvo en 18,2 MB.
- Crear los diez mundos físicos cuesta unos 2,4 s y preparar la cuadrícula de la ciudad, 0,3 s, medidos en Node.
- Chrome sin pantalla, con otra partida abierta en el mismo equipo: 13-20 FPS en el Museu con la versión anterior y 16 con esta, en tandas alternas. Las lecturas absolutas de ese momento no son representativas. Con la gráfica más libre se leyeron entre 42 y 49 FPS en Ajuntament, Serrans y Mestalla.
- El HTML autónomo ocupa 6 807 225 bytes; la cartografía aporta 1,1 MB.

## Tráfico en Serrans · 29 de diciembre de 2026

- Chrome sin ventana, 1366 × 768, turismo en marcha por el Carrer del Guadalaviar: 60 FPS, el tope de la pantalla, con 0, 8 y 40 coches. Son lecturas de pocos segundos en un solo punto; con otros programas usando la gráfica se leyeron valores menores. Falta medir una partida real.
- Cálculo del tráfico en Node: unos 0,03 ms por paso con 8 coches y 0,2-0,3 ms con 40, de los 16,7 ms disponibles a 60 FPS.
- Crear la red de carriles cuesta unos 0,3 s al empezar.
- Seis simulaciones de 400 s con 40 coches, en cuatro puntos de la zona: ningún contacto entre coches.

## Tráfico en toda la ciudad · 29 de diciembre de 2026

- 125/125 pruebas. Incluyen el trayecto de Serrans a la Ciutat de les Arts conducido solo con teclas entre 8 coches, con dos semillas, sin saltos, bloqueos ni choques. Después de los últimos ajustes se repitieron las 30 de red, tráfico, conducción, inicio y mundo.
- Cálculo en Node cruzando la ciudad a 60 km/h: 0,05 ms por paso con 8 coches y 0,14 ms con 40. Uno de cada mil pasos supera 1 ms con 8 coches y 2 ms con 40; el peor fue de 15 ms.
- Crear la red al empezar cuesta unos 0,7 s. Una ruta nueva, entre 1 y 18 ms.
- Barrido de 221 zonas con 30 coches durante 60 s: ninguna atascada y 9 contactos leves en 9 sitios. En coordenadas del mapa: (-5308, -514), (-2266, -2655), (-1290, -560), (-4503, 1483), (-3264, 2987), (-2366, 428), (-1566, -1583), (-4480, -245) y (300, 183). La zona más lenta, (-4580, 1700), circula a 8 km/h de media.
- Chrome sin ventana, 1366 × 768, acelerando 5 s mientras otra ventana ocupaba el 67 % de la gráfica: 26, 52 y 54 FPS con 0, 8 y 40 coches. En otra tanda, 14 y 23 FPS en Serrans con 8 y 40 coches, 17 en la Ciutat de les Arts y 50 en Mestalla. Las lecturas cambian más por la otra carga que por el tráfico y no sirven como medida del juego. Falta repetirlas con el equipo libre.

## Túria con desnivel · 29 de diciembre de 2026

- Suite completa: 142/142. Después de corregir el eje y la posición de los pilares se repitieron 44: río, ciudad, red, tráfico, conducción, mundo, inicio, cubiertas y detalle de calles. Las de río comprueban que todos los carriles quedan a cota 0, que se baja y se sube por una rampa sin saltos, que pretiles y muros retienen al turismo y al tanque, y que se pasa bajo un puente.
- Chrome sin ventana, 1366 × 768, 12 coches, parado sobre el Pont dels Serrans: entre 55 y 60 FPS con el río visible y unos 60 con él oculto, en tandas alternas de 3 s.
- El río añade unos 45 000 triángulos en 14 mallas. Crear su geometría cuesta unos 0,15 s y su mapa de alturas, 0,13 s, medidos en Node.
- No se ha repetido el barrido de 221 zonas de tráfico: la red no ha cambiado y todos sus carriles y giros siguen libres de obstáculos según las pruebas.

## Torres de Serrans · 29 de diciembre de 2026

- 202 piezas y unos 41 000 triángulos, sin contar los fosos. Las juntas de los sillares se dibujan en el material y no añaden piezas.
- Chrome sin ventana, 1366 × 768, vista inicial con la grúa parada: 59,8 FPS de media en 4 s. Es una sola lectura, con el tope de la pantalla en 60 y otra partida abierta en el equipo.
- La grúa guiada llega al 100 % en unos 240 s de juego. Antes de hacer que parte de las hiladas se deshaga, 80 de las 202 piezas sueltas seguían en su sitio; después, 2.
- Suite completa: 148/148.

## Ajuntament y su plaza · 29 de diciembre de 2026

- Ajuntament: 149 piezas y unos 54 000 triángulos. La grúa guiada llega al 100 % en unos 300 s de juego; quedan menos de 12 piezas sueltas en su sitio.
- La plaza añade unos 88 000 triángulos y 24 llamadas de dibujo en la vista inicial. Los chorros se calculan en la gráfica. Solo proyecta sombra el cuerpo de los edificios, no los huecos ni los balcones, y los barrotes se ocultan a más de 150 m.
- Chrome sin ventana, 1366 × 768, con otra carga en la gráfica, alternando la plaza visible y oculta: 39,4 y 41,0 FPS en una tanda; 32,3 y 38,2 en otra. Antes de quitar las sombras del relieve eran 39,9 y 50,6. No se ha medido con el equipo libre.
- Suite repartida en seis grupos: 152 de 153. La única fallida comparaba las cubiertas con alturas ya corregidas; se cambió para usar el mapa original y pasa. Después se separaron las sombras y se añadió una prueba; se repitieron las de Ajuntament, cubiertas y ciudad, 18/18.

## Estació del Nord, Plaça de Bous y ferrocarril · 29 de diciembre de 2026

- Estació: 168 piezas y unos 62 000 triángulos. Plaza de toros: 168 piezas y unos 103 000. La grúa guiada derriba las dos por completo entre los edificios del mapa, en unos 360 y 420 s de juego; quedan menos de 8 piezas sueltas en su sitio.
- Chrome sin ventana, 1366 × 768, alternando cada 2,5 s. En la estación, 49,3 FPS con todo, 53,2 sin vías ni trenes y 56,6 quitando además la explanada. En el Ajuntament, 53,2 y 54,5 con y sin ferrocarril. Es una sola tanda por sitio.
- Simular una hora con unos 65 trenes lleva 14 s en Node, incluida la búsqueda de solapes: ninguno se queda atascado y todos los recorridos dan servicio. Crear la red cuesta unos 0,24 s.
- Bajo tierra, los túneles de distinto nivel se cruzan en planta y en las rampas pueden acercarse a menos de 3 m en vertical. No se ve durante el viaje.
- Suite completa: 178/178, repartida en grupos.
