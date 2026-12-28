# Arquitectura

El bucle de `src/main.ts` acumula tiempo y entrega pasos fijos de 1/60 s a la simulación. La pausa detiene el avance. La cámara lenta reduce el tiempo acumulado sin alterar la gravedad ni la duración de cada paso. Se limitan a cinco los pasos de recuperación por cuadro.

## Destrucción

El generador produce 403 piezas en cuatro plantas. Las columnas, forjados y elementos de fachada forman un grafo dirigido. Cada pieza recibe identificadores de soporte anteriores al suyo para propagar una pérdida de apoyo en orden. Los ajustes generales están en `src/config.ts` y los materiales en `src/physics/materials.ts`.

Cada pieza comienza con un cuerpo fijo de Rapier. Una colisión de la bola con una pieza unida genera daño local. Las piezas que pierden soporte entran en una cola con retardo. Las de vidrio pasan a partículas, parte de la fábrica se divide en fragmentos y el resto pasa a cuerpos dinámicos. Los escombros interactúan entre sí y con el suelo. La bola atraviesa los restos sueltos para que el retorno permanezca libre.

## Grúa

Una unión de cuerda conecta la masa dinámica y la punta cinemática. Al cambiar la longitud se reemplaza la unión. El cable se dibuja entre sus extremos y no colisiona por separado. La ayuda para apuntar usa los mismos límites de giro y recogida que el mando manual.

El chasis cinemático se conduce con W/S y A/D, con aceleración, frenada y giro sobre el sitio. Q/E orienta la torreta 360° respecto a las orugas e I/K regula el cable. La dirección global de la pluma combina ambos ángulos y determina el lanzamiento, la recuperación y el filtro de impactos de la bola. Dos colisionadores de orugas empujan los restos; una consulta con la caja girada del chasis impide atravesar piezas fijas. Los límites incluyen todo el chasis, no solo su centro. No se simulan desniveles ni estabilidad de la grúa.

No hay avance automático al derribar piezas. G solicita una colocación y un apuntado: devuelve el chasis a la orientación de trabajo, busca una franja delante del edificio y ajusta la torreta y el cable. Comprueba los obstáculos y cancela la ayuda si se bloquea, sin teletransporte ni búsqueda de rutas. Cualquier mando manual la cancela. `Rig.travel` limita las franjas de esta ayuda, mientras que `Site.craneArea` limita la conducción manual; si se omite se amplía `Site.area` para el chasis pesado.

## Representación

Three.js dibuja instancias agrupadas por geometría y material. Balcones, persianas y cornisas guardan transformaciones locales respecto a las piezas. Las texturas se generan con Canvas. El sonido usa Web Audio y se activa con el primer gesto.

La reconstrucción libera la cola de eventos y el mundo de Rapier, crea una simulación nueva y vuelve a utilizar la escena, mallas, luces, materiales y partículas. El DOM y los manejadores de entrada se crean una sola vez.

## Distribución

Vite genera los archivos web. Después, `scripts/offline.mjs` integra JavaScript, CSS, Inter y licencias en un HTML autónomo. Rapier incorpora WebAssembly. El empaquetador comprueba que no queden rutas a los recursos de Vite y falla si cambia la estructura de salida.

## Sector y vistas

El importador de `scripts/import-osm.ts` funciona fuera del juego. Vite incorpora el GeoJSON como texto. La proyección, el generador determinista de decoración y la representación del suelo están en `src/geo`. El cargador transforma cada posición de longitud y latitud en un desplazamiento al este y al sur. Se aplica una única rotación al grupo urbano para orientar el solar según los ejes existentes de la simulación.

Las fachadas y cubiertas irregulares comparten una geometría con colores por vértice. Cada grupo de detalle reutiliza instancias de piezas repetidas. El grupo exterior de detalles se activa al renderizar la cámara aérea. Las sombras del entorno distante forman parte de la textura de suelo.

La vista de sector detiene el bucle de simulación y usa un render bajo demanda. La cámara ortográfica usa la misma escala y centro que el plano 2D. La proyección de las etiquetas tiene en cuenta el acortamiento del eje norte-sur por la inclinación de cámara. Al regresar se libera el lienzo de pantalla completa, se conserva la textura de plano para posteriores aperturas y se restablece el reloj del bucle.

## Maquinaria y cambio de herramienta

`Simulation.selectExcavator` habilita los cuerpos de la máquina activa y deshabilita los de la otra. Se conservan el mundo, las piezas, los escombros y las posiciones y orientaciones de ambas máquinas, incluida la posición de la bola. Al recuperar la grúa se anulan las velocidades de la bola y los mandos pendientes, sin recolocarla sobre el frente de trabajo. Al abandonar un objetivo se detienen la conducción y la ayuda de su grúa; los restos pueden seguir asentándose.

`src/physics/excavator.ts` usa un chasis y un cazo cinemáticos. La tracción diferencial y la torreta mantienen rumbos independientes. La pluma, el balancín y el cazo comparten pivotes y límites de `src/config.ts`. Un ajuste de elevación mantiene los bordes del cazo sobre el suelo. El perfil del cazo se representa con cinco placas en Rapier. El contacto con los restos se resuelve en el motor. Para causar daño a elementos fijos se comprueba la intersección de las placas, la velocidad y el intervalo entre impactos.

`src/view/excavator.ts` consume esa misma pose. Los cuatro conjuntos hidráulicos ajustan la distancia entre sus apoyos. Los patines recorren dos bucles animados en una malla de instancias. `src/view/track-marks.ts` reutiliza 184 marcas en un búfer circular. La cámara de cabina sigue la torreta y la de seguimiento interpola la posición con el tiempo entre cuadros. Cada elemento de audio continuo se crea una sola vez tras un gesto.

El modelo es una simplificación para el juego. La pluma y los cilindros son visuales. No se simulan presión real, suspensión, vuelco ni deformación del suelo. La protección de cámara exterior es aproximada y puede producir oclusión al girar cerca de una fachada.

## Escenarios y piezas con malla

`src/mission/site.ts` define cada escenario: grúa, radio de daño, límites de conducción, cámara y generador de piezas. `VARA` conserva las dimensiones originales de `src/config.ts`; el Hemisfèric y el puente usan la grúa `HEAVY`. `Simulation` calcula el frente de lo que queda en pie para la ayuda opcional de colocación.

`src/mission/solid.ts` genera placas curvas y barras barridas. La malla resultante se dibuja en `src/view/solids.ts` y su envolvente convexa es el colisionador de Rapier, de modo que ambas comparten vértices. Las piezas muy curvas deben dividirse, porque la envolvente convexa rellena su concavidad. El daño sigue usando la caja que contiene cada pieza.

La ayuda para apuntar compensa la altura que gana la bola a lo largo de su arco. La cámara, la niebla y la zona con sombras siguen a la máquina en estos escenarios.

## Escenario común

`src/mission/complex.ts` coloca cada objetivo en el sistema de coordenadas del complejo. Cada uno tiene su propio mundo de Rapier y trabaja en coordenadas locales. La orientación inicial y la ayuda de la grúa trabajan hacia −x; la conducción y los golpes manuales pueden orientarse en cualquier dirección. Al cambiar de objetivo se mueve y gira el entorno (`src/view/complex.ts`) y se recupera la maquinaria de ese objetivo. Así la física no pierde precisión y solo se simula la zona activa, más los escombros del objetivo anterior durante doce segundos. Los escombros de un objetivo no pueden tocar otro; tampoco hay conducción continua entre sus mundos. La dirección del sol es fija respecto a la zona de trabajo, por lo que las sombras cambian de orientación al cambiar de objetivo.

`src/ui/start.ts` resuelve la entrada: sin una misión válida se muestra el selector y `start()` retorna antes de crear mundos de Rapier o el renderizador. `?mission=vara` inicia el escenario original, `?mission=arts` el complejo y el identificador de un objetivo modelado permite abrirlo directamente. Volver a elegir escenario recarga la página; no hay persistencia de la partida.

El Museu, el Palau y l'Àgora usan variantes ficticias de `HEAVY` con pluma más alta. `Machine` reutiliza las variantes visuales según altura, alcance, chasis y radio de bola, evitando conservar la pluma incorrecta al cambiar de objetivo.

`drawSolid` comparte geometrías locales repetidas dentro de un mismo `Batch`. La clave redondea coordenadas a 0,1 mm para ignorar ruido de coma flotante; los colisionadores siguen recibiendo los vértices originales. Cada instancia conserva su propietario, transformación, tinte y visibilidad. El caché está asociado débilmente al lote, no a una lista global de escenas. No se utiliza `BatchedMesh`.

## Arsenal

`src/physics/arsenal.ts` contiene los datos de las tres máquinas de combate (`CRAFTS`) y un único modelo de conducción, puntería y disparo. No crea cuerpos en Rapier: se mueve por cálculo directo y consulta el mundo con rayos y esferas a través de la interfaz `Field`, que implementa `Simulation`. Los proyectiles también son datos y cada paso traza un rayo entre su posición anterior y la siguiente, de modo que no atraviesan piezas finas.

`Simulation.select(tool)` deja activos solo los colisionadores de la máquina en uso. Las explosiones pasan por el mismo `Structure.impact` que la bola y el cazo, con el radio escalado por la onda de cada escenario. Cuando hay más de `maxAwake` escombros en movimiento, las piezas pequeñas derribadas con explosivos se convierten en polvo. La grúa y la excavadora no tienen ese límite.

`src/view/crafts.ts` define los modelos con las herramientas de `src/view/kit.ts`, que funden las piezas por material y animan las orugas según el recorrido de cada lado. Son diseños propios con proporciones genéricas. `src/view/arsenal.ts` los dibuja una vez tras la pantalla de carga, para que elegir una máquina no detenga el juego, y `src/view/chase.ts` es su cámara. `Building.sync` reescribe solo las piezas que se mueven o acaban de cambiar.
