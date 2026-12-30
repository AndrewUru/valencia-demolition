# Arquitectura

El bucle de `src/main.ts` acumula tiempo y entrega pasos fijos de 1/60 s a la simulación. La pausa detiene el avance. La cámara lenta reduce el tiempo acumulado sin alterar la gravedad ni la duración de cada paso. Se limitan a cinco los pasos de recuperación por cuadro.

## Destrucción

Cada monumento genera sus piezas en `src/mission`. Pilares, forjados y fachadas forman un grafo dirigido. Cada pieza recibe identificadores de soporte anteriores al suyo para propagar una pérdida de apoyo en orden. Los ajustes generales están en `src/config.ts` y los materiales en `src/physics/materials.ts`.

Cada pieza comienza con un cuerpo fijo de Rapier. Una colisión de la bola con una pieza unida genera daño local. Las piezas que pierden soporte entran en una cola con retardo. Las de vidrio pasan a partículas, parte de la fábrica se divide en fragmentos y el resto pasa a cuerpos dinámicos. Los escombros interactúan entre sí y con el suelo. La bola atraviesa los restos sueltos para que el retorno permanezca libre.

## Grúa

Una unión de cuerda conecta la masa dinámica y la punta cinemática. Al cambiar la longitud se reemplaza la unión. El cable se dibuja entre sus extremos y no colisiona por separado. La ayuda para apuntar usa los mismos límites de giro y recogida que el mando manual.

El chasis cinemático se conduce con W/S y A/D, con aceleración, frenada y giro sobre el sitio. Q/E orienta la torreta 360° respecto a las orugas e I/K regula el cable. La dirección global de la pluma combina ambos ángulos y determina el lanzamiento, la recuperación y el filtro de impactos de la bola. Dos colisionadores de orugas empujan los restos; una consulta con la caja girada del chasis impide atravesar piezas fijas. No se simulan desniveles ni estabilidad de la grúa.

No hay avance automático al derribar piezas. G solicita una colocación y un apuntado: devuelve el chasis a la orientación de trabajo, busca una franja delante del edificio y ajusta la torreta y el cable. Comprueba los obstáculos y cancela la ayuda si se bloquea, sin teletransporte ni búsqueda de rutas. Cualquier mando manual la cancela. `Rig.travel` limita las franjas de esta ayuda, mientras que la conducción manual no tiene límites.

## Representación

Three.js dibuja instancias agrupadas por geometría y material. Balcones, persianas y cornisas guardan transformaciones locales respecto a las piezas. Las texturas se generan con Canvas. El sonido usa Web Audio y se activa con el primer gesto.

La reconstrucción libera la cola de eventos y el mundo de Rapier, crea una simulación nueva y vuelve a utilizar la escena, mallas, luces, materiales y partículas. El DOM y los manejadores de entrada se crean una sola vez.

## Distribución

Vite genera los archivos web. Después, `scripts/offline.mjs` integra JavaScript, CSS, Inter y licencias en un HTML autónomo. Rapier incorpora WebAssembly. El empaquetador comprueba que no queden rutas a los recursos de Vite y falla si cambia la estructura de salida.

## Mundo

`src/mission/world.ts` reúne la ciudad. Cada monumento de `landmarks.ts` tiene su propio mundo de Rapier, en coordenadas locales y con el frente mirando a +x. La máquina pertenece siempre a uno. `World.roam()` la entrega a otro cuando el punto de trabajo (la punta de la pluma, el cazo o lo que hay delante) queda al menos 8 m más cerca de él, convirtiendo posición, rumbo, velocidad y proyectiles; nunca durante un golpe. Así la física conserva precisión a varios kilómetros del origen y solo avanza el monumento activo, más los que hayan recibido daño en los últimos doce segundos.

`Simulation` recibe un `Outside`: rayos, empujes, contactos y explosiones que salen de su zona. Los resuelven `src/physics/town.ts`, que guarda los bloques de la ciudad en una cuadrícula de 40 m sin crear colisionadores, y los demás monumentos. Los escombros de un monumento no chocan con los edificios corrientes ni con otro monumento.

La escena usa coordenadas del mapa. Las máquinas y las cámaras viven en un grupo `stage` colocado en el marco del monumento activo. En cada entrega se mueve ese grupo y se convierte la cámara, por lo que el cambio no se ve. Efectos, huellas, sombras y árboles trabajan en coordenadas del mapa.

`src/view/city.ts` construye teselas de 240 m alrededor de la máquina, como mucho una por fotograma, y libera las lejanas. Ventanas, bajos comerciales y líneas de la calzada se calculan en el sombreador. La niebla oculta el borde. `src/ui/map.ts` dibuja la ciudad una vez en un lienzo que comparten el minimapa y el mapa grande. `src/view/reveal.ts` abre los árboles que quedan entre la cámara y la máquina.

## Cauce del Túria

`src/geo/river.ts` es la única fuente de alturas del terreno. `River.height(x, z, from)` devuelve calle, tablero, rampa o lecho según la altura desde la que se pregunta, así que bajo un puente hay dos suelos. Los muros, pretiles y laterales de rampa son barreras de una sola cara que actúan en un intervalo de alturas: el pretil frena al coche de la calle y no al que pasa por debajo. `Town` combina todo eso con los edificios. Los pilares son bloques con base y coronación bajo la calle.

El tráfico no cambia, porque sus carriles siguen a cota 0. `World.body` deja de avisarle del jugador cuando este baja al lecho. La grúa y la excavadora trabajan solo a nivel de calle y `World.swap` las rechaza abajo.

`src/mission/plaza.ts` reúne los datos de la plaça de l'Ajuntament: obstáculos, mobiliario, arbolado y edificios con fachada propia. `fronts()` corrige su altura y los marca con `dressed` para que `CityView` no los dibuje; siguen deteniendo las máquinas. `src/view/facades.ts` levanta esas fachadas y `src/view/plaza.ts` dibuja el resto. Quioscos, farolas y bancos ceden como los árboles y vuelven al reconstruir.

`src/view/river.ts` dibuja lecho, muros, tableros, bóvedas y rampas. El suelo de la ciudad lleva un hueco con el mismo contorno. `src/view/city.ts` apoya en el lecho el césped, los senderos, los árboles y los pabellones, y mantiene las calzadas a cota 0.

## Maquinaria y cambio de herramienta

`Simulation.selectExcavator` habilita los cuerpos de la máquina activa y deshabilita los de la otra. `World.swap` coloca la máquina nueva en el sitio de la anterior.

`src/physics/excavator.ts` usa un chasis y un cazo cinemáticos. La tracción diferencial y la torreta mantienen rumbos independientes. La pluma, el balancín y el cazo comparten pivotes y límites de `src/config.ts`. Un ajuste de elevación mantiene los bordes del cazo sobre el suelo. El perfil del cazo se representa con cinco placas en Rapier. El contacto con los restos se resuelve en el motor. Para causar daño a elementos fijos se comprueba la intersección de las placas, la velocidad y el intervalo entre impactos.

`src/view/excavator.ts` consume esa misma pose. Los cuatro conjuntos hidráulicos ajustan la distancia entre sus apoyos. Los patines recorren dos bucles animados en una malla de instancias. `src/view/track-marks.ts` reutiliza 184 marcas en un búfer circular. La cámara de cabina sigue la torreta y la de seguimiento interpola la posición con el tiempo entre cuadros. Cada elemento de audio continuo se crea una sola vez tras un gesto.

El modelo es una simplificación para el juego. La pluma y los cilindros son visuales. No se simulan presión real, suspensión, vuelco ni deformación del suelo. La protección de cámara exterior es aproximada y puede producir oclusión al girar cerca de una fachada.

## Monumentos y piezas con malla

`src/mission/site.ts` define cada monumento: grúa, radio de daño, cámara, generador de piezas y suelo decorativo. La mayoría usa variantes de la grúa `HEAVY`. `src/mission/stadium.ts` genera los dos estadios. `Simulation` calcula el frente de lo que queda en pie para la ayuda opcional de colocación.

`src/mission/solid.ts` genera placas curvas y barras barridas. La malla resultante se dibuja en `src/view/solids.ts` y su envolvente convexa es el colisionador de Rapier, de modo que ambas comparten vértices. Las piezas muy curvas deben dividirse, porque la envolvente convexa rellena su concavidad. El daño sigue usando la caja que contiene cada pieza.

La ayuda para apuntar compensa la altura que gana la bola a lo largo de su arco. La cámara, la niebla y la zona con sombras siguen a la máquina.

## Entrada y grúas

`src/ui/start.ts` resuelve la entrada: sin un monumento válido en `?mission=` se muestra la pantalla de inicio y no se crea ningún mundo ni el renderizador. Elegir otro punto de partida recarga la página; no hay persistencia.

El Museu, el Palau y l'Àgora usan variantes ficticias de `HEAVY` con pluma más alta. `Machine` reutiliza las variantes visuales según altura, alcance, chasis y radio de bola, evitando conservar la pluma incorrecta al cambiar de objetivo.

`drawSolid` comparte geometrías locales repetidas dentro de un mismo `Batch`. La clave redondea coordenadas a 0,1 mm para ignorar ruido de coma flotante; los colisionadores siguen recibiendo los vértices originales. Cada instancia conserva su propietario, transformación, tinte y visibilidad. El caché está asociado débilmente al lote, no a una lista global de escenas. Las formas que se repiten menos de cuatro veces se unen por material en un `BatchedMesh`.

## Arsenal

`src/physics/arsenal.ts` contiene los datos de las tres máquinas de combate (`CRAFTS`) y un único modelo de conducción, puntería y disparo. No crea cuerpos en Rapier: se mueve por cálculo directo y consulta el mundo con rayos y esferas a través de la interfaz `Field`, que implementa `Simulation`. Los proyectiles también son datos y cada paso traza un rayo entre su posición anterior y la siguiente, de modo que no atraviesan piezas finas.

`Simulation.select(tool)` deja activos solo los colisionadores de la máquina en uso. Las explosiones pasan por el mismo `Structure.impact` que la bola y el cazo, con el radio escalado por la onda de cada monumento. Cuando hay más de `maxAwake` escombros en movimiento, las piezas pequeñas derribadas con explosivos se convierten en polvo. La grúa y la excavadora no tienen ese límite.

`src/view/crafts.ts` define los modelos con las herramientas de `src/view/kit.ts`, que funden las piezas por material y animan las orugas según el recorrido de cada lado. Son diseños propios con proporciones genéricas. `src/view/arsenal.ts` los dibuja una vez tras la pantalla de carga, para que elegir una máquina no detenga el juego, y `src/view/chase.ts` es su cámara. `Building.sync` reescribe solo las piezas que se mueven o acaban de cambiar.

## Luz y acabado

- `src/view/air.ts` calcula el cielo, el sol y las luces para cualquier hora, sin escena. Sus uniformes los comparten el cielo, el agua, los cristales de las fachadas y las farolas.
- `src/view/sky.ts` los aplica y prepara el reflejo de los materiales brillantes a partir del mismo cielo, cada doce minutos de juego.
- `src/view/finish.ts` es el acabado: sombras de contacto a media resolución desde la profundidad, halo en cinco tamaños, tono, color y grano. La escena se dibuja una sola vez y no hay dependencias nuevas.
- `src/view/lamps.ts` coloca farolas en las calles cercanas. Su luz y la de los faros del tráfico son manchas aditivas sobre el suelo; solo los faros del jugador iluminan de verdad.
- `src/view/occlusion.ts` deja sin dibujar los monumentos y plazas que tapan los edificios, con rayos a las esquinas de su caja; los trenes hacen lo mismo. La distancia de ciudad y la niebla dependen de la calidad.
- `src/view/cast.ts` coloca a los personajes donde hay que ir, según `Career.host`, y los rótulos de los locales y negocios.
- `src/view/balconies.ts` añade balcones, cornisas, toldos, contraventanas y aparatos de aire a las fachadas cercanas, con las mismas cuentas que el sombreador que las pinta de lejos (`layout.ts`). Las ventanas se ven hundidas en el muro por desplazamiento en el sombreador, sin geometría.
- `src/view/leaves.ts` genera las hojas y su sombra. `CityView.foliage` da copas con hojas a los árboles cercanos y devuelve las sencillas al alejarse.
- `src/view/quality.ts` define las tres calidades y decide cuándo cambiar en automático.

## Tráfico

- `scripts/import-roads.ts` divide las calles en tramos entre cruces, aplica sentidos y giros prohibidos y conserva solo el mayor conjunto en el que desde cualquier tramo se llega a todos los demás.
- `src/geo/profile.ts` y `src/geo/underpass.ts` dan la altura de las vías que no van a cota 0. `Town` pregunta primero a `Underpasses` (altura, muros, línea de visión) y, si no responde, al cauce y a los edificios. `Link.bore` une cada tramo con su túnel y `apart` decide si dos cosas están a distinto nivel. Detalles y decisiones en [INFRAESTRUCTURA.md](INFRAESTRUCTURA.md).
- `src/view/underpass.ts` dibuja los túneles en sectores de unos 48 m con un solo material. La cámara de persecución baja y se acerca cuando hay techo.
- `src/traffic/network.ts` crea los carriles, los recortes en los cruces, las trayectorias de giro y sus conflictos (por geometría), y calcula rutas con A*. Calcular paradas y conflictos de toda la ciudad lleva unos 10 s, así que lo hace el importador (`Network.detail()`) y el juego solo los lee (`Network.learn()`). Si se cambia la geometría de los carriles hay que volver a importar.
- `src/traffic/traffic.ts` mueve los coches a 60 pasos por segundo, sin cuerpos de Rapier. Cada uno guarda la distancia, reserva su paso por el cruce y rodea lo que bloquea su carril si hay otro libre. Tras un golpe pasa a deslizarse como un obstáculo. Aparecen y se retiran fuera de la vista.
- `src/traffic/police.ts` convierte una patrulla del tráfico en perseguidora: `Traffic.enlist` la saca de su carril y `discharge` la devuelve. De lejos sigue las calles legales hacia el último sitio donde se vio al jugador; de cerca va directa y frena a su lado. Las infracciones solo cuentan si una patrulla con línea de visión las ve.
- `World.flow()` presenta al tráfico la máquina del jugador y aplica el choque. El turismo es una máquina más de `arsenal.ts`, con modo `road` y sin armas.
- `SIZES` reúne medidas, masa, aceleración y frecuencia de cada tipo. Los vehículos largos solo toman giros en los que caben (`roomy`) y no sueltan el cruce hasta que sale la cola. Un coche adelanta a otro más lento tras avisar con el intermitente, y nadie entra en un cruce al que el jugador va a llegar a la vez.
- `src/traffic/signals.ts` agrupa los cruces de calles principales y calcula el color a partir de un reloj, sin guardar estado por semáforo. El rojo impide reservar el cruce; las reservas y la preferencia siguen actuando en verde. `src/view/signals.ts` dibuja postes y líneas de detención.
- `src/view/cars.ts` dibuja todos los vehículos con 28 mallas instanciadas como máximo; las abolladuras y el quemado se calculan en el material con un atributo por instancia. También dibuja las flechas de la ruta y la vista de depuración (F4).

## Ferrocarril

- `scripts/import-rail.ts` une los tramos de cada relación de OpenStreetMap y guarda, para cada recorrido, qué parte de cada vía usa. Esas posiciones se miden sobre la propia vía: así dos líneas que la comparten hablan del mismo punto.
- `src/rail/route.ts` calcula el perfil de profundidad, las paradas y lo que un tren debe reservar: vías, nudos, cruces y tramos de vía única usados en ambos sentidos.
- `src/rail/railway.ts` decide diez veces por segundo y mueve los trenes en cada paso. Un tren solo avanza por lo que ha reservado y puede frenar siempre antes del final de su reserva. Un tramo único que acaba en una terminal admite un tren cada vez. Lo que lleve 150 s parado se retira cuando nadie lo ve.
- `Railway.closing` indica a `Traffic` los pasos cerrados y `Railway.walls` entrega a `Town.movers` los coches cercanos como muros. Los trenes reciben como obstáculos la máquina y los turismos.
- `src/rail/ride.ts` contiene el viaje. Subir adelanta la simulación ferroviaria hasta que el tren elegido está en el andén. Mientras dura, la máquina y las ruinas quedan en pausa.
- `src/view/rail.ts` dibuja las vías en celdas de 320 m, con balasto, traviesas y raíles en el material, y los trenes en dos mallas instanciadas por tipo. `src/view/tunnel.ts` crea el túnel de la línea en curso en una capa de cámara propia, de modo que bajo tierra no se dibuja la ciudad.
