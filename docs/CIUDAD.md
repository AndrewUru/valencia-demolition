# La ciudad

El mundo mide unos 8 × 8 km, de la Ciutat de les Arts al Nou Mestalla. Una unidad es un metro. El origen es el centro del Hemisfèric y el eje X sigue el eje mayor del complejo; en los mapas el norte queda arriba.

## Origen y licencia

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). El extracto derivado es `src/geo/city.json`. Conserva la atribución y la licencia al redistribuirlo. El entorno detallado de la Ciutat de les Arts tiene sus propios archivos: `arts.json` y `garden.json`.

```sh
npm run import:city                              # descarga desde Overpass
node scripts/import-city.ts --input extracto.json # usa un extracto ya descargado
```

## Qué es dato y qué es estimación

- **De OpenStreetMap:** contorno de 21 419 edificios, trazado de 6 277 tramos de calle, 5 514 zonas verdes, pistas y láminas de agua, y 44 251 árboles.
- **Altura:** 12 084 edificios tienen altura o número de plantas en el mapa. En los otros 9 335 se estima a partir de los vecinos.
- **Estimado:** fachadas, perfiles tridimensionales de cubiertas, anchura de muchas calles y forma de los árboles. Las fachadas no representan las reales. El color y el patrón visto desde arriba de casi todas las cubiertas ordinarias se obtienen del PNOA, como se explica a continuación.
- El terreno es plano salvo el cauce del Túria, que está 5 m por debajo de las calles. El único túnel para coches es el [Túnel de les Grans Vies](INFRAESTRUCTURA.md), a −5,5 m. El paso elevado de Giorgeta conecta con Peris i Valero a una altura estimada de 8,4 m sobre las vías.

## Comportamiento

Los edificios corrientes son sólidos: hay que rodearlos o sobrevolarlos, y detienen los disparos. No se pueden derribar. Los árboles caen al paso de las máquinas. No hay personas; el tráfico circula por toda la ciudad, alrededor del jugador.

## Cubiertas medidas en PNOA

`src/geo/roofs.json` contiene 21 394 mediciones de cubiertas ordinarias, identificadas por el contorno completo y la altura del edificio. Algunos contornos repetidos comparten medición; 18 edificios sin muestras utilizables conservan el acabado estimado. Reordenar los edificios no cambia la correspondencia; modificar su geometría invalida la medición hasta volver a importar.

La fuente es el [WMS oficial PNOA Máxima Actualidad](https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities), capa `OI.OrthoimageCoverage`. Las consultas de la capa `OI.MosaicElement` realizadas en las 51 regiones de extracción indican **mayo de 2024**, con resolución de origen de **0,25 m**. La descarga se realizó el 29 de diciembre de 2026. Las URL de cada petición y la fecha identificada en cada región se guardan en los metadatos; la resolución de descarga es menor y variable según el tamaño de la región.

El servicio declara `CC BY 4.0 scne.es`. Atribución de esta transformación: **Obra derivada de PNOA 2024 CC-BY 4.0 scne.es**. Se conservan el reconocimiento visible al iniciar y en la ayuda, las [condiciones del IGN](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) y la procedencia dentro del HTML autónomo. Los contornos utilizados para delimitar las cubiertas siguen siendo de OpenStreetMap bajo ODbL.

El importador calcula la mediana de color dentro de cada contorno, apartándose de sus bordes y rechazando vegetación verde y sombras muy oscuras. También genera un pequeño recorte reproyectado de 11 × 11 muestras por cubierta en una sola textura de 2048 × 2048, con márgenes repetidos y sin mipmaps para evitar mezclar edificios vecinos. La confianza almacenada es el porcentaje de píxeles interiores utilizables, no una medida de precisión geográfica.

Los datos describen el **aspecto en planta**: terrazas, teja, manchas y divisiones visibles desde arriba. No determinan alturas, pendientes, cumbreras ni fachadas. El contorno de la geometría sigue procediendo de OpenStreetMap y las cubiertas del modelo siguen siendo planas, con algunos pretiles estimados. La textura solo se aplica a las caras superiores.

Para regenerar los datos se necesita Python con `numpy` y `Pillow`:

```sh
npm run import:roofs -- --retrieved AAAA-MM-DD
python scripts/import-roofs.py --offline --retrieved AAAA-MM-DD --output cubiertas-reproducidas.json
python -m unittest discover -s tests -p roof_import_test.py
```

Las ortofotos originales quedan en la caché temporal externa `valencia-pnoa-roofs`, configurable con `--cache`. El juego distribuye únicamente las mediciones y el atlas reducido, y funciona sin red. La reconstrucción sin conexión se comprobó idéntica byte a byte utilizando la misma caché y fecha de extracción.

## Jardín del Turia

Los polígonos de parques, zonas verdes, pistas y árboles del cauce proceden del extracto de OpenStreetMap. En el sector de la Ciutat de les Arts se conservan los caminos, estanques y vegetación detallados de `garden.json`. En el resto, el extracto no incluye caminos peatonales: el juego dibuja paseos **estimados**, ajustados al interior de los polígonos grandes del jardín y evitando las pistas deportivas cartografiadas. No son un levantamiento de los recorridos reales.

La descripción municipal de los [tramos 1–3](https://jardins.valencia.es/es/jardin/jardin-del-turia-tramos-1-2-3), [4–6](https://jardins.valencia.es/es/jardin/jardin-del-turia-tramos-4-5-6) y [13–16](https://jardins.valencia.es/es/jardin/jardin-del-turia-tramos-13-14-15-16) sirve de referencia para la mezcla de paseos, vegetación y zonas deportivas.

### Cauce y puentes

`src/geo/river.json` contiene el contorno de los muros, 19 tableros y 12 bajadas. Se genera con `npm run import:river`. Las calles y los tableros están a cota 0 y el lecho, a −5 m.

- **De OpenStreetMap:** posición, contorno y nombre de los puentes, y límites del jardín.
- **Publicado:** el número de arcos de los cinco puentes históricos y la forma general del Pont de l'Exposició. Las fuentes están en [Referencias arquitectónicas](REFERENCIAS_ARQUITECTURA.md#puentes-del-túria).
- **Medido y simplificado:** la profundidad. El modelo digital del terreno MDT05 del IGN da entre 3 y 6 m según el tramo, con mediana de 4. El juego usa 5 m en todo el recorrido para que las máquinas quepan bajo los tableros. Atribución: **obra derivada de MDT05 CC-BY 4.0 scne.es**.
- **Estimado:** la línea exacta de los muros, que se ajusta a calles y edificios cercanos; el grosor de los tableros (0,9 m), los pilares y las barandillas de los puentes modernos, los tajamares, las flores y la altura de 4 m de los pabellones del jardín.
- **Inventado para el juego:** las 12 bajadas para vehículos, de 7 m de ancho y 48 m de rampa. No corresponden a rampas reales.

En la Ciutat de les Arts el lecho sube hasta la cota de las calles, porque el recinto se modeló a nivel. Al oeste, el cauce termina en un muro detrás del Pont del Nou d'Octubre.

Las texturas fotográficas de césped, asfalto y pavimento proceden de [ambientCG Grass001](https://ambientcg.com/view?id=Grass001), [Asphalt001](https://ambientcg.com/view?id=Asphalt001) y [PavingStones036](https://ambientcg.com/view?id=PavingStones036), publicadas con licencia CC0 1.0. Se han reducido a 512 × 512 y se incluyen en el juego autónomo. Son materiales genéricos, no fotografías georreferenciadas de las calles de València.

## Red ferroviaria

`src/geo/rail.json` contiene 312 vías, 36 recorridos, 80 andenes y 84 bocas de metro. Se genera con `npm run import:rail`.

- **De OpenStreetMap:** trazado de las vías, tramos subterráneos y su nivel relativo, ancho ibérico o estándar, recorrido y paradas de cada línea, andenes y bocas. Están L1, L2, L3, L5, L7 y L9; los tranvías L4, L6 y L10; Cercanías C-1, C-2, C-3, C-5 y C-6; y el AVE entre Joaquín Sorolla y Madrid.
- **Publicado:** las longitudes de los trenes que sirven de modelo: Civia de cinco coches, unos 98 m; [serie 4300 de FGV](https://es-academic.com/dic.nsf/eswiki/1080149), 60,5 × 2,55 m; una composición AVE, 200 m.
- **Estimado:** la profundidad de los túneles (11, 17 y 23 m según el nivel), las velocidades máximas en la ciudad, los postes, la altura de los andenes y la orientación de las bocas, que sigue la calle más próxima.
- **Inventado para el juego:** frecuencias y tiempos de parada (metro y tranvía cada 5 min, Cercanías cada 4, AVE cada 7), el interior de túneles y estaciones, la decoración de los trenes y las barreras y semáforos de los cruces. No es un horario real.
- **Simplificado:** el corredor de C-3, C-5 y C-6 aparece en el mapa con una sola vía común, así que los trenes se turnan. Los cruces a distinto nivel con calles son cruces a nivel.

Los bloques del mapa que ocupaban la Estació del Nord y la Plaça de Bous se retiran al cargar (`src/mission/quarter.ts`); `city.json` no cambia.

## Red de tráfico

`src/geo/roads.json` cubre la misma zona que el mapa. Contando cada sentido por separado, incluye 527 km de calles y 6 629 tramos. El comando `npm run import:roads` incorpora los dos sentidos del túnel a partir de los perfiles guardados y calcula las líneas de parada y los conflictos entre giros. Usa `npm run import:underpass` para renovar las mediciones de los túneles.

- **De OpenStreetMap:** trazado, sentidos únicos, número de carriles cuando consta, límite de velocidad cuando consta y giros prohibidos.
- **Estimado:** el número de carriles y el límite donde faltan, la anchura de carril (3,3 m), la línea de parada, las trayectorias dentro de los cruces y la preferencia (calle de mayor categoría y, a igualdad, quien viene por la derecha).
- **Fuera de la red:** calles peatonales y residenciales de prioridad peatonal, accesos restringidos, tramos cartografiados bajo un edificio y callejones sin salida. También los tramos que atraviesan un monumento, los giros que cortarían la esquina de un edificio y, donde dos calzadas de sentido contrario quedan una sobre otra, la de menor categoría.
- **Simplificado.** Fuera del cauce, de Grans Vies y del paso elevado de Giorgeta, los pasos a distinto nivel se representan como cruces en los que solo se puede seguir recto.
- No hay carriles bus. Los semáforos están en 176 cruces de calles principales elegidos por la forma de la red: son estimados, no un inventario municipal. Sus postes son visuales y no frenan a las máquinas. Los pasos de peatones del piloto de Serrans son decoración estimada.

## Aceras y detalle viario de Serrans

`src/view/road-detail.ts` añade detalle visual en un radio de 650 m alrededor de Serrans. Las aceras tienen una altura de 15 cm respecto a la calzada, textura de pavimento, caras de bordillo y rampas hacia los pasos de peatones. Las marcas se orientan con los carriles de la red de tráfico; los dos sentidos de una misma calle comparten aceras y pasos.

Los pasos se sitúan en los accesos a cruces de tres o más calles. El aparcamiento en línea ocupa una franja adicional fuera de los carriles de circulación. En algunas vías anchas se dibujan tramos ciclistas separados, conservando únicamente recorridos continuos de al menos 25 m. Se rechazan superficies que invaden edificios u otras calzadas.

Estas ubicaciones y dimensiones son **estimadas**, no un inventario municipal. Las plazas todavía no tienen coches estacionados y los bordillos son visuales: no cambian la física ni añaden normas de prioridad al tráfico. Las superficies se agrupan por celdas y se ocultan a distancia; reutilizan la textura fotográfica de pavimento incluida en el juego autónomo.
