# València Demolition

Versión 0.3.0 · Maquinaria. Alterna entre una excavadora de orugas y una grúa de demolición en una obra ficticia de Vara de Quart, rodeada por un sector de 500 × 500 m basado en OpenStreetMap. El objetivo es desprender las 403 piezas de un edificio de cuatro plantas.

La pantalla de inicio permite elegir **Vara de Quart** o **Ciudad de las Artes y las Ciencias**. El complejo está en desarrollo: Palau de les Arts, Hemisfèric, Museu de les Ciències, Àgora (CaixaForum), Pont de l'Assut de l'Or y Pont de Montolivet ya son demolibles en un escenario común. Sus modelos combinan medidas publicadas y perfiles estimados; no son réplicas exactas. Dentro del complejo, **N** cambia de objetivo y **R** reconstruye el actual. Desde la pausa, **Elegir escenario** vuelve al inicio e inicia una partida nueva al elegir.

Enlaces directos: `?mission=vara`, `?mission=arts`, `?mission=museu`, `?mission=palau` o `?mission=agora`. Consulta el [estado de la misión](docs/MISION_CIUDAD_ARTES.md) y sus [referencias arquitectónicas](docs/REFERENCIAS_ARQUITECTURA.md).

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

Pulsa **V** para abrir el hangar, o una tecla de **1** a **0**. Además de la grúa (1) y la excavadora (2) hay ocho máquinas de combate ficticias, disponibles en los dos escenarios:

| Tecla | Máquina | Arma principal | Arma especial |
| --- | --- | --- | --- |
| 3 | Tanque pesado | Cañón | Demoledor |
| 4 | Torreta de asedio | Cañón rotatorio | Salva de seis misiles |
| 5 | Helicóptero de ataque | Cohetes | Misil guiado |
| 6 | Avión de ataque | Cañón | Cinco bombas; el aro marca dónde caen |
| 7 | Robot de guerra | Plasma | Enjambre de diez misiles |
| 8 | Caminante acorazado | Láser doble | Rayo pesado |
| 9 | Platillo volante | Rayo tractor, que levanta los escombros | Pulso gravitatorio |
| 0 | Caza estelar | Láseres | Torpedo de energía |

Apunta con el ratón. **Espacio** o clic dispara; **F** o el botón derecho usa el arma especial. **W / S** y **A / D** conducen, **I / K** cambian la altura y **Q / E** desplazan de lado al helicóptero y al platillo. **G** fija la pieza en pie más cercana y **C** pasa a la cabina. Todas embisten lo que tocan. El daño solo afecta al objetivo activo. Son diseños propios: los de ciencia ficción se inspiran en el género y no reproducen vehículos de ninguna película.

## Explorar el sector

Pulsa **M** o el botón **Sector** del encabezado. La simulación se detiene mientras miras el barrio. Alterna **Vista 3D** y **Plano**, arrastra para desplazarte y usa la rueda, los botones de zoom o la pinza con dos dedos. Pulsa **Obra** para acercarte a la grúa, la mira para encuadrar todo el sector y **Aa** para ocultar o mostrar las calles. **M**, **Esc** y **Volver a la obra** reanudan la partida desde el mismo punto.

Sin WebGL 2 queda disponible el plano interactivo, con descarga de los datos. La demolición y la vista aérea 3D sí necesitan WebGL 2.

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
| M | Explorar el sector o volver a la obra |
| C | Centrar la vista |
| T | Cámara lenta |
| R / F5 | Reconstruir al instante / con confirmación |
| P o Esc | Pausa y ayuda |
| H / F3 | Interfaz / estadísticas |

El desplazamiento se limita al recinto del objetivo activo. El chasis no atraviesa sus piezas fijas y las orugas empujan escombros; el entorno decorativo no tiene colisiones. G se detiene si encuentra un obstáculo: maniobra manualmente y vuelve a solicitar la ayuda. Para pasar a otro objetivo del complejo usa N o el plano. Al cambiar de máquina se conserva la posición y orientación de ambas.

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
| `npm test` | Pruebas de física, estructura, cámaras, maquinaria, cartografía, controles y entrada a escenarios |
| `npm run test:memory` | Sesenta reconstrucciones por escenario: Vara y los seis objetivos del complejo, 420 mundos en total |
| `npm run build` | Valida TypeScript y genera la versión web y el HTML autónomo en `dist` |
| `npm run preview` | Sirve la compilación local |

## Documentación

- [Diseño de juego](docs/GAME_DESIGN.md)
- [Sector, importación y licencia](docs/SECTOR.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Plan de desarrollo](docs/ROADMAP.md)
- [Rendimiento y validación](docs/PERFORMANCE.md)

La versión autónoma incluye las licencias de Three.js, Rapier e Inter. Datos del sector y del complejo de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Parte del arbolado del complejo es obra derivada de PNOA CC-BY 4.0 scne.es. El juego funciona sin consultas a servicios de mapas.
