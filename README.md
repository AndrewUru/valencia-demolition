# València Demolition
<img width="1672" height="941" alt="Excavadora y bola de demolición en Valencia" src="https://github.com/user-attachments/assets/ec3e4038-324e-4abc-9928-873bb7083d1f" />


Versión 0.5.0 · Ciudad abierta. Doce monumentos demolibles de València en un único mundo, unidos por las calles reales de OpenStreetMap. Las máquinas pasan de uno a otro conduciendo o volando, sin cargas ni cortes.

**Monumentos:** Hemisfèric, Pont de l'Assut de l'Or, Pont de Montolivet, Museu de les Ciències, Palau de les Arts, Àgora (CaixaForum), Ajuntament, Estació del Nord, Plaça de Bous, Torres de Serrans, Mestalla y Nou Mestalla. Los modelos combinan medidas publicadas y perfiles estimados; no son réplicas exactas. Los edificios corrientes son sólidos, frenan máquinas y disparos, pero no se pueden derribar.

La pantalla de inicio permite elegir por dónde empezar. Enlace directo: `?mission=` y el identificador `hemisferic`, `assut`, `montolivet`, `museu`, `palau`, `agora`, `ajuntament`, `nord`, `bous`, `serrans`, `mestalla` o `nou-mestalla`. Consulta [la ciudad y sus datos](docs/CIUDAD.md) y las [referencias arquitectónicas](docs/REFERENCIAS_ARQUITECTURA.md).

## Moverse por la ciudad

| Control | Acción |
| --- | --- |
| Mayús | Marcha rápida, mientras se conduce o se vuela |
| M, o el minimapa | Mapa de la ciudad: elegir destino o viajar a él |
| N | Marcar el siguiente monumento como destino |
| B | Viaje rápido al destino marcado |

El destino se señala con una columna de luz, una línea en el minimapa y la distancia. El progreso se cuenta por monumento y para toda la ciudad. **R** reconstruye el monumento más cercano; el menú de pausa, la ciudad entera. No hay guardado entre recargas.

## Metro, tranvía, Cercanías y AVE

Los trenes circulan por el trazado real y paran en sus estaciones. Cerca de una boca de metro, una parada o una estación aparece el nombre a la izquierda.

| Control | Acción |
| --- | --- |
| X | Ver los próximos trenes y subir; a bordo, pedir la próxima parada |
| 1–0 | Elegir un tren de la lista |
| Espacio, mantenido | Ir más deprisa |
| C | Cambiar entre la cabina y el exterior |
| Ratón | Mirar a los lados desde la cabina |

Al bajar, la máquina aparece en el carril más cercano a la salida. Los trenes frenan ante las máquinas y no se pueden atravesar ni destruir. Para empezar junto a la estación: `?mission=nord&vehicle=car`. Con `?mission=nord&trains=0` se arranca sin trenes en marcha; van entrando con el tiempo.

## Modo historia: «Llegar sin nada»

`?story=1`, o la primera tarjeta de la pantalla de inicio. Álex llega a la Estació del Nord con doce euros y un patinete, reparte para una casa de comidas de Russafa y acaba peleando la calle entera a una inmobiliaria. Son diez misiones, encargos sueltos entre ellas y negocios que dan ingresos. La partida se guarda en el navegador; `?story=new` la borra y empieza de nuevo. El guion está en [docs/HISTORIA.md](docs/HISTORIA.md).

| Tecla | Acción |
| --- | --- |
| W/S, A/D, Espacio | Conducir y frenar |
| J | Móvil: encargos, negocios y dejar la misión |
| V | Cambiar entre patinete y turismo, parado |
| Espacio o Intro | Seguir una conversación |

Si una patrulla te ve saltarte un semáforo, correr 25 km/h por encima del límite o chocar, te sigue. Hay tres niveles de búsqueda. Se termina al pasar un rato sin que nadie te vea; en el cauce del Túria, bajo el nivel de las calles, no te ven.

## Calidad gráfica y hora del día

Se eligen en el menú de pausa (P) y se recuerdan en el navegador.

- **Calidad:** Baja dibuja directamente; Media añade halos, tono y color; Alta añade sombras de contacto, más resolución y el doble de alcance para balcones y hojas. En Baja no hay balcones con volumen ni hojas sueltas. Automática empieza en Media y baja sola si el juego va lento.
- **Hora:** mañana, tarde, atardecer, noche o que pase el tiempo, con un día de media hora. El modo historia empieza así.

Para capturas y pruebas, la dirección admite `&hour=19.3` y `&quality=0`, `1` o `2`.

### A pie de calle

En **Media y Alta**, las fachadas cercanas tienen cornisas escalonadas, dinteles de piedra o parasoles metálicos según la altura y el estilo del bloque. El relieve, la rugosidad y el metal a la vista varían con el desgaste. Al atardecer se encienden las letras y los marcos de los comercios. Algunas farolas llevan una senyera que ondea con el viento.

La niebla volumétrica aprovecha las sombras del sol y el cono de los faros. Se calcula a un tercio de la resolución por eje, con 10 muestras en Media y 20 en Alta. En los túneles se desactiva. En **Baja** se mantiene la bruma de distancia y se omiten las banderas, las molduras y los rótulos adicionales.

Álex y los cinco personajes de la historia comparten un esqueleto de 15 huesos en las tres calidades. Al girar el patinete, los brazos siguen los puños del manillar. Quien espera al jugador en una misión levanta el brazo para saludar.

Para probarlo, abre `?mission=nord&vehicle=car&quality=1&hour=19.35` y recorre las calles de Russafa. Con **7** pasas al patinete. Para comprobar los faros y los rótulos de noche, vuelve a entrar con `&hour=23`.

### Faros y reflejos

La pintura y los cristales reflejan las fachadas próximas, los faros, los pilotos de freno y los destellos de las patrullas. Se usa el contorno de los edificios para estimar la fachada que se vería en el reflejo. Las ventanas son una aproximación. La calidad Media tiene en cuenta hasta seis luces y seis paredes cercanas y la Alta hasta doce de cada tipo. En Baja se omite este cálculo y se conservan los haces de luz.

Los faros siguen las rampas del puente y del túnel. Durante el día se encienden al acercarse a una boca y se apagan al salir. Para recorrer ambas zonas de noche en calidad Media, abre uno de estos enlaces en el juego.

- `?mission=nord&vehicle=car&giorgeta=peris&hour=23&quality=1`
- `?mission=nord&vehicle=car&grans-vies=germanies&hour=23&quality=1`

## Conducir entre el tráfico

En **Paso elevado de Giorgeta** elige **Hacia Peris i Valero** o **Hacia Giorgeta** para cruzar por encima de las vías. Los dos accesos corresponden al modo libre. El tráfico lateral sigue circulando a nivel de calle.

En **Túnel de les Grans Vies** elige **Hacia Germanies** o **Hacia Ramón y Cajal**. Empiezas en el carril derecho, unos 36 m antes de la bajada. Sigue la calzada bajo las vías de la Estació del Nord hasta volver a la superficie. Puedes cambiar la hora desde la pausa con **P**.

En la pantalla de inicio, «Cruzar la ciudad en coche» te deja al volante en la plaça de Santa Mònica, junto a las Torres de Serrans, con una ruta de 4,7 km hasta la Ciutat de les Arts. «Paseo corto» termina en el cauce del Túria, a 1,6 km. El turismo también se elige en el juego con V o 6, el patinete con 7, y la ruta a cualquier destino se marca con N o en el mapa.

| Control | Acción |
| --- | --- |
| W / S | Acelerar / frenar y marcha atrás |
| A / D | Dirección |
| Espacio | Freno de mano |
| F | Claxon |
| C | Interior / exterior |
| F4 | Ver carriles, giros y rutas de los coches cercanos |

El jardín del Túria está 5 m por debajo de las calles y los puentes lo cruzan por encima. Se puede bajar con el turismo, el tanque o la torreta por las rampas señaladas con flechas claras en el mapa. La más cercana a la salida está frente a las Torres de Serrans, en la otra orilla. La grúa y la excavadora no bajan.

Hay 24 vehículos alrededor del jugador en toda la ciudad: utilitarios, berlinas, SUV, taxis, furgonetas, camiones, autobuses, motos y alguna patrulla. Para probar otra cantidad, hasta 60: `?mission=serrans&vehicle=car&traffic=40`. Los cruces principales tienen semáforos; `&lights=0` los quita.

## Probar la excavadora

Pulsa **2**, o **V** y **Excavadora**. La máquina empieza orientada hacia la fachada. Pulsa **Espacio** para hacer un ciclo completo. El cazo se extiende, baja, arrastra y se recoge. Si ya hay un hueco delante, gira con **Q / E** o avanza con **W**. Usa **C** para ver el cazo desde la cabina. Puedes volver a la grúa con **1** y completar el derribo sin perder las piezas que ya cayeron.

| Control | Excavadora |
| --- | --- |
| W / S | Avanzar / retroceder |
| A / D | Girar el tren de orugas a izquierda / derecha |
| Q / E | Girar la torreta independientemente de las orugas |
| I / K | Subir / bajar la pluma |
| J / L | Recoger / extender el brazo |
| U / O | Cerrar / abrir el cazo |
| Espacio, clic o Excavar | Lanzar un ciclo de excavación |
| G o Alinear | Centrar la torreta y recoger el brazo |
| C | Alternar entre la cabina y la cámara de seguimiento |
| Arrastrar | Mirar desde la cabina u orbitar en el exterior |
| V | Abrir el hangar para cambiar de máquina |
| R | Reconstruir la obra y reposicionar ambas máquinas |
| P o Esc | Pausa y ayuda específica de la máquina |

Los mandos inferiores se pueden mantener pulsados y combinar. Mover la pluma, el brazo o el cazo manualmente interrumpe el ciclo. El panel muestra la velocidad, el ángulo de la torreta respecto a las orugas y la distancia al suelo del borde más bajo del cazo. Los vehículos se alternan en la misma obra. Cambiar de máquina interrumpe la maniobra en curso.

## Arsenal

Pulsa **V** para abrir el hangar, o una tecla de **1** a **5**. Además de la grúa (1) y la excavadora (2) hay tres máquinas de combate ficticias, disponibles en toda la ciudad:

| Tecla | Máquina | Arma principal | Arma especial |
| --- | --- | --- | --- |
| 3 | Tanque pesado | Cañón | Demoledor |
| 4 | Torreta de asedio | Cañón rotatorio | Salva de seis misiles |
| 5 | Helicóptero de ataque | Cohetes | Misil guiado |

Apunta con el ratón. **Espacio** o clic dispara; **F** o el botón derecho usa el arma especial. **W / S** y **A / D** conducen, **I / K** cambian la altura y **Q / E** desplazan de lado al helicóptero. **G** fija la pieza en pie más cercana y **C** pasa a la cabina. Todas embisten lo que tocan. Son diseños propios.

## Jugar sin instalar nada

Si has clonado el repositorio de GitHub, sigue primero los pasos de [desarrollo](#desarrollo) y ejecuta `npm run build`. El juego sin conexión se genera en `dist/Valencia-Demolition.html`.

Abre **Valencia-Demolition.html** con doble clic en un navegador de escritorio con WebGL 2 y WebAssembly. Si recibiste el ZIP, descomprímelo antes. El archivo incluye el motor, la tipografía, los materiales y el código del juego. Para jugar sin conexión no hace falta Node. El `index.html` de la raíz es la entrada de desarrollo y depende de Vite.

### Controles de la grúa

1. Pulsa **Espacio** o **Golpear** y espera a que vuelva la bola.
2. Conduce con **W/S** y gira las orugas con **A/D**, igual que en la excavadora. La grúa frena al soltar los mandos y ya no avanza sola al despejar un tramo.
3. Usa **Q/E** para orientar la torreta y **I/K** para subir o bajar la bola. **G** o **Apuntar** coloca la grúa ante un tramo en pie; tú decides cuándo golpear. Cualquier mando manual cancela esa ayuda.
4. Al llegar al 100 %, la grúa recoge la bola. Pulsa **R** para reconstruir.

| Control | Acción |
| --- | --- |
| Espacio, clic o Golpear | Lanzar la bola. Mantener Espacio repite el golpe |
| W / S o ↑ / ↓ | Avanzar / retroceder |
| A / D o ← / → | Girar las orugas |
| Q / E | Girar la torreta 360° respecto a las orugas |
| I / K | Subir / bajar la bola |
| G | Colocar la grúa y apuntar hacia un tramo en pie |
| Botón derecho | Tensar y soltar para balancear |
| Arrastrar y rueda | Orbitar y acercar |
| C | Centrar la vista |
| T | Cámara lenta |
| R / F5 | Reconstruir al instante / con confirmación |
| P o Esc | Pausa y ayuda |
| H / F3 | Interfaz / estadísticas |

Las máquinas no atraviesan edificios ni piezas fijas y las orugas empujan escombros; los árboles ceden a su paso. G solo funciona cerca de un monumento y se detiene si encuentra un obstáculo: maniobra a mano y vuelve a pedir la ayuda. Al cambiar de máquina, la nueva aparece en el mismo sitio.

En pantallas táctiles hay mandos de marcha, dirección, torreta y cable, toque para golpear, arrastre para orbitar y gesto de pinza para cambiar el zoom. Se recomienda la orientación horizontal. El audio se activa tras el primer gesto.

## Desarrollo

Usa Node 22.18 o superior y npm. En una copia nueva, desde la raíz del proyecto, ejecuta estos comandos.

```sh
npm ci
npm run dev
```

Abre la URL que imprime Vite. Con las dependencias instaladas basta con el segundo comando.

| Comando | Resultado |
| --- | --- |
| `npm test` | Pruebas de física, monumentos, ciudad, trayectos, cámaras, maquinaria y controles |
| `npm run test:memory` | Sesenta reconstrucciones de cada monumento, 720 mundos en total |
| `npm run import:city` | Regenera `src/geo/city.json` desde OpenStreetMap |
| `npm run import:roads` | Regenera la red de tráfico desde OpenStreetMap y conecta los túneles guardados en `src/geo/underpasses.json` |
| `npm run import:underpass` | Actualiza los datos de los túneles desde OpenStreetMap y el modelo del terreno del IGN y reconstruye sus conexiones |
| `npm run import:rail` | Regenera vías, líneas y estaciones, `src/geo/rail.json`, desde OpenStreetMap |
| `npm run build` | Valida TypeScript y genera la versión web y el HTML autónomo en `dist` |
| `npm run preview` | Sirve la compilación local |

## Documentación

- [Diseño de juego](docs/GAME_DESIGN.md)
- [Ciudad, datos y licencia](docs/CIUDAD.md)
- [Ciudad de las Artes y las Ciencias](docs/MISION_CIUDAD_ARTES.md)
- [Túneles y pasos a distinto nivel](docs/INFRAESTRUCTURA.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Plan de desarrollo](docs/ROADMAP.md)
- [Rendimiento y validación](docs/PERFORMANCE.md)

La versión autónoma incluye las licencias de Three.js, Rapier e Inter. Datos de la ciudad de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Parte del arbolado del complejo es obra derivada de PNOA CC-BY 4.0 scne.es. El juego funciona sin consultas a servicios de mapas.
