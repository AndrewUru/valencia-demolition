# Ciudad de las Artes y las Ciencias

Los seis monumentos del complejo forman parte de la [ciudad abierta](CIUDAD.md). Los modelos combinan medidas publicadas, mediciones cartográficas y formas estimadas: no son réplicas exactas. Las cifras de pruebas de este documento son las de la fecha que indica cada apartado.

## Monumentos

El complejo tiene seis de nueve objetivos demolibles, modelados en metros y colocados en su posición y orientación relativas:

- **Hemisfèric**: 141 piezas. Cubierta opaca, arcos de borde, puntales, parasoles, cancelas y cúpula interior.
- **Puente de l'Assut de l'Or**: 90 piezas, 29 tirantes y 4 retenidas, con los viaductos de acceso hasta las dos plazas. El tablero cuelga del pilono: si se corta un tramo cae todo lo que queda hacia el extremo libre, y si cae el pilono cae el vano principal.
- **Pont de Montolivet**: 84 piezas. Viaducto recto sobre columnas al norte y dos calzadas curvas sobre apoyos en V al sur, unidos por el estribo central.
- **Museu de les Ciències**: 374 piezas. Cubierta plegada en 21 módulos con púas al sur y picos en voladizo al norte; cortina de vidrio norte sobre una terraza elevada; arquería sur con marquesina y dos escaleras; testeros con paneles blancos, puntales inclinados, lamas y muro en arco; cinco árboles de hormigón y dos niveles de plataformas simplificadas.
- **Palau de les Arts**: 206 piezas. Pluma apoyada en la plaza oeste y en la torre escénica, dos cáscaras con el hueco romboidal, casco interior, cubierta principal, terrazas ajardinadas y pasarela. Si cae la torre, cae la mitad volada de la pluma; si cae el pie de una cáscara, caen sus paños centrales inferiores y resisten los que apoyan en las costillas.
- **Àgora (CaixaForum València)**: 179 piezas. Flancos azules con 49 nervios por lado sobre pilares inclinados y zócalo de vidrio, dos arcos blancos, acristalamiento, lamas en V con lucernario central y proas plegadas en ambos extremos. Si caen los pilares de un tramo, caen su flanco y el arco que sostiene; las proas se apoyan solas.

Las medidas publicadas, las medidas sobre plano y las estimadas se distinguen en [Referencias arquitectónicas](REFERENCIAS_ARQUITECTURA.md). Ninguno es una réplica exacta. El reparto de apoyos está pensado para el juego y no es un cálculo estructural. Los tirantes son visuales y no colisionan.

La maquinaria de estos escenarios es ficticia: una grúa de 46 m de altura y 26 m de alcance. Esa configuración no alcanza directamente la coronación de 55 m del Museu: este objetivo utiliza una variante de 74 m de altura, 34 m de alcance y franjas de apuntado asistido de ±62 m. El Palau usa otra de 92 m de altura y 40 m de alcance, que trabaja desde la plaza oeste hacia Montolivet, y l'Àgora la misma pluma desde el estanque sur. La pluma visible cambia con el objetivo y se reutiliza al volver. La excavadora conserva su tamaño; en la prueba del Museu recorre el extremo este y alcanza la arquería sur. El terreno es plano. Los estanques tienen una lámina de agua poco profunda que las máquinas cruzan sin efecto físico.

El Umbracle es un volumen orientativo: su planta procede de OpenStreetMap, su altura es estimada y no se puede demoler. El Oceanogràfic aún no tiene volumen.

## Validación del Museu y límites

Los puntos siguientes describen la primera versión, de 188 piezas. La actual se ha comparado en Chrome con fotografías de la fachada sur, los testeros y la cortina norte; sus cifras están en PERFORMANCE.md.

- `npm test`: 61/61 pruebas; `npm run build` correcto. Estado comprobado el 27 de diciembre de 2026.
- Pruebas automáticas de dimensiones, normales por volumen firmado, colisionadores convexos y grafo de apoyos. El edificio permanece estable sin impactos.
- Demolición con los controles de ayuda y golpes de la grúa hasta el 100 %, mediante contactos de Rapier. Una ejecución desde la configuración inicial terminó con 128 lanzamientos; no es una puntuación garantizada para cualquier secuencia.
- La excavadora llega desde su posición inicial a la fachada sur mediante conducción y desprende una pieza con el cazo. No se ha comprobado cada ruta posible por el recinto.
- Pruebas de N/R con eventos de teclado, reconstrucción de un objetivo conservando los demás y cambio de geometría de la grúa. No equivalen a una revisión de interacción en navegador.
- `npm run test:memory` ampliado a 60 ciclos por escenario: el inicial y los cuatro objetivos del complejo, 300 mundos en total. No detectó crecimiento sostenido de varios MiB; no mide GPU.
- Inspección de geometría mediante proyecciones por CPU. El servicio de acceso al navegador no estaba disponible: quedan pendientes la aprobación visual en WebGL, la pantalla de selección y N/R dentro del navegador real. **La aceptación visual de esta tarea sigue abierta.**
- El Museu comparte geometrías repetidas en 28 grupos de instancias para sus piezas y detalles, más la malla de fragmentos. No se ha introducido `BatchedMesh`.
- FPS pendientes con el resto de programas cerrado (F3). Los anteriores 25/49 FPS no son una medida comparable. Si una nueva medición baja de 40 FPS, optimizar antes de añadir otro edificio.

## Entorno del Pont de l'Assut de l'Or

El puente enlaza al norte con la plaça de les Falleres Majors, junto a El Corte Inglés y Aqua Multiespacio, y al sur con la plaza situada junto al Centro Comercial El Saler. Calles, plazas y edificios proceden de OpenStreetMap (`src/view/streets.ts`). Son sólidos, pero no se pueden dañar.

En la realidad el tablero llega a la altura de las calles, sobre las márgenes del río. El terreno del juego es plano, así que los accesos descienden en rampa hasta él, con más pendiente que los reales. La grúa empieza en la plaza norte.

## Validación del Palau y límites

- `npm test`: 71/71; `npm run build` y `npm run test:memory` (360 mundos) correctos el 27 de diciembre de 2026.
- La demolición asistida con la grúa llega al 100 %. La excavadora llega al apoyo de la pluma en la plaza y lo daña; no se han comprobado otras rutas.
- Revisado en Chrome: aspecto desde varios ángulos, golpes, apuntado con G y cambio de objetivo con N. No se ha visto una partida completa en el navegador.

## Jardines, agua y vegetación

El entorno procede de `src/geo/garden.json`: 413 zonas verdes, 45 láminas de agua, 271 caminos, 183 setos y 3989 árboles. Es decorado y no tiene colisiones.

- **De OpenStreetMap**: contornos de césped, jardines y agua, islas, senderos, carril bici, setos (incluido el laberinto) y la posición de los árboles cartografiados.
- **Medido en la ortofoto PNOA** con `scripts/measure-trees.py`: posición y radio de las copas que faltaban en el Jardí del Túria, el recinto del Oceanogràfic y el solar del sureste, y el contorno de ese solar.
- **Estimado**: especies, alturas, arbustos, flores, colores y profundidad del agua. Las palmeras se asignan por zonas según la ortofoto. Se omiten los árboles que caerían sobre la calzada dibujada, cuya anchura es aproximada.

La grúa y la excavadora derriban los árboles que tocan; vuelven a su sitio al reconstruir. El agua refleja un degradado del cielo, no los edificios. Con la preferencia de movimiento reducido, el agua queda quieta.

Para regenerar los datos: `python scripts/measure-trees.py <extracto.json> src/geo/crowns.json` (requiere numpy y Pillow) y `node scripts/import-garden.ts --input <extracto.json>`.

## Validación de l'Àgora y límites

- `npm test`: 76/76; `npm run build` y `npm run test:memory` (420 mundos) correctos el 27 de diciembre de 2026.
- La demolición asistida con la grúa llega al 100 % en unos siete minutos de juego. La excavadora llega a la proa sur y la daña.
- Revisado en Chrome: aspecto desde varios ángulos, primeros golpes, cambio de máquina y plano. No se ha visto una partida completa en el navegador.

Orden propuesto, pendiente de confirmar: Umbracle, Oceanogràfic y, por último, pasarelas y otros puentes.
