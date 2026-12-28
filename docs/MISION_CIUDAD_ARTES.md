# Misión: Ciudad de las Artes y las Ciencias

La misión consiste en demoler una reproducción realista del complejo de la Ciudad de las Artes y las Ciencias de València, incluidos sus puentes. La imagen aérea aportada por el jugador es la referencia inicial de distribución. Los modelos actuales combinan medidas publicadas, mediciones cartográficas y formas estimadas: no son réplicas exactas.

## Alcance

- Recrear el conjunto y su entorno inmediato en su posición y orientación relativas, con los estanques, recorridos y accesos necesarios para reconocerlo y recorrerlo.
- Incluir el Palau de les Arts, el Hemisfèric, el Museu de les Ciències, el Umbracle, el Àgora y el Oceanogràfic, así como los puentes del complejo. La imagen muestra el puente de l'Assut de l'Or; el inventario completo de puentes debe verificarse con la delimitación del escenario.
- Hacer destructibles los edificios y puentes incluidos en el objetivo. La misión termina cuando se hayan demolido todos, no solo el primer edificio.
- Mantener la grúa y la excavadora como maquinaria jugable, con desplazamiento y alcance adecuados a un escenario de esta escala. Mostrar el progreso total y por objetivo, permitir consultar el mapa y reconstruir la misión completa.

## Trabajo necesario

1. Delimitar el área e inventariar edificios, puentes y elementos exteriores con fuentes verificables y derechos de uso adecuados. La captura por sí sola no determina alturas, geometría oculta ni detalles constructivos.
2. Conseguir o producir modelos 3D y mediciones contrastables; registrar sus fuentes, licencias y precisión. No presentar una aproximación visual como copia exacta.
3. Sustituir las suposiciones del solar único por un escenario mayor, navegación de maquinaria, selección de objetivos y carga por zonas. El mapa actual representa Vara de Quart y no sirve como cartografía de esta misión.
4. Dividir cada estructura en piezas destructibles y conexiones, incluyendo apoyos y tableros de puentes; adaptar los presupuestos físicos y gráficos al conjunto.
5. Verificar los objetivos, su accesibilidad con ambas máquinas, el progreso, la reconstrucción, el rendimiento y la correspondencia visual y dimensional con las fuentes.

## Escenario común jugable

La página de inicio permite elegir **Vara de Quart** o **Ciudad de las Artes y las Ciencias**. También se puede volver al selector desde «Elegir escenario» en el menú de pausa. Vara conserva su edificio y maquinaria originales. Los enlaces directos siguen disponibles: `?mission=vara`, `?mission=arts` y `?mission=museu` (también los identificadores de los otros objetivos).

El complejo tiene seis de nueve objetivos demolibles, modelados en metros y colocados en su posición y orientación relativas:

- **Hemisfèric**: 141 piezas. Cubierta opaca, arcos de borde, puntales, parasoles, cancelas y cúpula interior.
- **Puente de l'Assut de l'Or**: 90 piezas, 29 tirantes y 4 retenidas, con los viaductos de acceso hasta las dos plazas. El tablero cuelga del pilono: si se corta un tramo cae todo lo que queda hacia el extremo libre, y si cae el pilono cae el vano principal.
- **Pont de Montolivet**: 84 piezas. Viaducto recto sobre columnas al norte y dos calzadas curvas sobre apoyos en V al sur, unidos por el estribo central.
- **Museu de les Ciències**: 374 piezas. Cubierta plegada en 21 módulos con púas al sur y picos en voladizo al norte; cortina de vidrio norte sobre una terraza elevada; arquería sur con marquesina y dos escaleras; testeros con paneles blancos, puntales inclinados, lamas y muro en arco; cinco árboles de hormigón y dos niveles de plataformas simplificadas.
- **Palau de les Arts**: 206 piezas. Pluma apoyada en la plaza oeste y en la torre escénica, dos cáscaras con el hueco romboidal, casco interior, cubierta principal, terrazas ajardinadas y pasarela. Si cae la torre, cae la mitad volada de la pluma; si cae el pie de una cáscara, caen sus paños centrales inferiores y resisten los que apoyan en las costillas.
- **Àgora (CaixaForum València)**: 179 piezas. Flancos azules con 49 nervios por lado sobre pilares inclinados y zócalo de vidrio, dos arcos blancos, acristalamiento, lamas en V con lucernario central y proas plegadas en ambos extremos. Si caen los pilares de un tramo, caen su flanco y el arco que sostiene; las proas se apoyan solas.

Las medidas publicadas, las medidas sobre plano y las estimadas se distinguen en [Referencias arquitectónicas](REFERENCIAS_ARQUITECTURA.md). Ninguno es una réplica exacta. El reparto de apoyos está pensado para el juego y no es un cálculo estructural. Los tirantes son visuales y no colisionan.

La maquinaria de estos escenarios es ficticia: una grúa de 46 m de altura y 26 m de alcance. Esa configuración no alcanza directamente la coronación de 55 m del Museu: este objetivo utiliza una variante de 74 m de altura, 34 m de alcance y franjas de apuntado asistido de ±62 m. El Palau usa otra de 92 m de altura y 40 m de alcance, que trabaja desde la plaza oeste hacia Montolivet, y l'Àgora la misma pluma desde el estanque sur. La pluma visible cambia con el objetivo y se reutiliza al volver. La excavadora conserva su tamaño; en la prueba del Museu recorre el extremo este y alcanza la arquería sur. El terreno es plano. Los estanques tienen una lámina de agua poco profunda que las máquinas cruzan sin efecto físico.

La grúa se conduce libremente dentro del recinto del objetivo activo con W/S y A/D, igual que la excavadora. La torreta gira 360° con Q/E y la bola sube o baja con I/K. No avanza sola al despejar el edificio. G solicita colocación y apuntado, se detiene ante obstáculos y se cancela con un mando manual. La cámara y las sombras siguen el desplazamiento en ambos ejes. Se conserva la pose al cambiar de máquina. Los mundos de los objetivos siguen separados: N o el plano cambia de zona y no existe aún conducción continua con colisiones por todo el complejo.

Con N, o desde el plano del menú de pausa, se cambia de objetivo sin perder el progreso del otro. El panel muestra el avance del objetivo actual y el del conjunto modelado. R reconstruye el objetivo actual y el menú permite reconstruir toda la misión. Cambiar de escenario desde el selector inicia una partida nueva; no hay guardado entre recargas. El Umbracle es un volumen orientativo: su planta procede de OpenStreetMap, su altura es estimada y no se puede demoler.

Siguen pendientes los modelos demolibles de los otros edificios y puentes y el Oceanogràfic, que aún no tiene volumen. La misión no puede completarse hasta que existan todos.

## Validación del Museu y límites

Los puntos siguientes describen la primera versión, de 188 piezas. La actual se ha comparado en Chrome con fotografías de la fachada sur, los testeros y la cortina norte; sus cifras están en PERFORMANCE.md.

- `npm test`: 61/61 pruebas; `npm run build` correcto. Estado comprobado el 27 de diciembre de 2026.
- Pruebas automáticas de dimensiones, normales por volumen firmado, colisionadores convexos y grafo de apoyos. El edificio permanece estable sin impactos.
- Demolición con los controles de ayuda y golpes de la grúa hasta el 100 %, mediante contactos de Rapier. Una ejecución desde la configuración inicial terminó con 128 lanzamientos; no es una puntuación garantizada para cualquier secuencia.
- La excavadora llega desde su posición inicial a la fachada sur mediante conducción y desprende una pieza con el cazo. No se ha comprobado cada ruta posible por el recinto.
- Pruebas de N/R con eventos de teclado, reconstrucción de un objetivo conservando los demás y cambio de geometría de la grúa. No equivalen a una revisión de interacción en navegador.
- `npm run test:memory` ampliado a 60 ciclos por escenario: Vara y los cuatro objetivos del complejo, 300 mundos en total. No detectó crecimiento sostenido de varios MiB; no mide GPU.
- Inspección de geometría mediante proyecciones por CPU. El servicio de acceso al navegador no estaba disponible: quedan pendientes la aprobación visual en WebGL, la pantalla de selección y N/R dentro del navegador real. **La aceptación visual de esta tarea sigue abierta.**
- El Museu comparte geometrías repetidas en 28 grupos de instancias para sus piezas y detalles, más la malla de fragmentos. No se ha introducido `BatchedMesh`.
- FPS pendientes con el resto de programas cerrado (F3). Los anteriores 25/49 FPS no son una medida comparable. Si una nueva medición baja de 40 FPS, optimizar antes de añadir otro edificio.

## Entorno del Pont de l'Assut de l'Or

El puente enlaza al norte con la plaça de les Falleres Majors, junto a El Corte Inglés y Aqua Multiespacio, y al sur con la plaza situada junto al Centro Comercial El Saler. Calles, plazas y edificios proceden de OpenStreetMap (`src/view/streets.ts`). Son decorado: no se pueden dañar y la maquinaria los atraviesa.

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
