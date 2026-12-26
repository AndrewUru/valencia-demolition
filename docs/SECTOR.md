# Vara de Quart · Sector 01

El sector mide 500 × 500 m. El centro de la proyección está en 39,458650° N y 0,405825° O. El plano y la vista aérea comparten el mismo sistema métrico. Una unidad de Three.js equivale a un metro. Los ejes del motor de demolición siguen la parcela. En el mapa, el norte queda arriba.

## Origen y licencia

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Los datos cartográficos se distribuyen bajo la [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). El sector derivado está en `src/geo/vara.geojson`. El propio juego permite descargarlo desde el botón **GeoJSON** del mapa. Conserva la atribución y la licencia al redistribuir los datos.

El extracto procede de [la API de OpenStreetMap](https://api.openstreetmap.org/api/0.6/map.json?bbox=-0.40980,39.45570,-0.40185,39.46160). La conversión descarta metadatos personales, conserva los identificadores de origen, filtra las clases de interés, recorta al cuadrado y simplifica contornos y líneas. Los datos pueden cambiar desde la creación de esta versión.

## Regenerar el archivo

El juego ya lleva el sector integrado. Los comandos de esta sección son exclusivos del desarrollo. La primera opción toma un archivo local en el formato JSON de la API OSM 0.6 con `bounds` y `elements`.

```sh
npm run import:osm -- --input extracto.json --output sector-nuevo.geojson
```

Para una actualización puntual puedes obtener un extracto pequeño directamente desde la API. El parámetro `--bbox` sigue el orden oeste, sur, este, norte. El centro predeterminado es el punto medio. El recuadro de entrada debe incluir el cuadrado completo y conviene reservar margen para las vías que cruzan el límite.

```sh
npm run import:osm -- --bbox=-0.40980,39.45570,-0.40185,39.46160 --center=-0.405825,39.45865 --output sector-nuevo.geojson
```

Comprueba las geometrías y el emplazamiento de la obra antes de sustituir `src/geo/vara.geojson`. Si omites `--output`, el importador escribe directamente sobre el sector del juego. Para otro solar hay que ajustar la orientación en `src/geo/sector.ts`, la decoración de la parcela y las pruebas específicas de Vara de Quart. Ejecuta `npm test` y `npm run build` después del cambio.

## Cobertura y aproximaciones

- Se incluyen 56 contornos de edificios, 155 tramos de circulación, 21 árboles cartografiados, 7 espacios verdes, 4 aparcamientos y 2 solares. Un tramo puede ser parte de una calle, una acera, un paso o un carril bici.
- La altura procede de la etiqueta de altura o del número de plantas cuando existe. Cuatro contornos de este recorte tienen niveles. En los demás se estima la altura visual. Las fachadas, vehículos y gran parte de la vegetación son decorativos.
- La proyección lineal emplea los radios de curvatura del elipsoide WGS84 en el centro. Está pensada para este sector pequeño. Se procesan vías cerradas y multipolígonos sencillos con un contorno exterior cerrado. Quedan fuera las relaciones complejas y los volúmenes parciales de un edificio.
- El plano 2D usa dibujos en Canvas. La vista 3D reutiliza las mallas del juego. Las calles y aceras se dibujan en una textura plana. El entorno no tiene colisionadores ni partes destructibles. El único edificio interactivo es el ficticio del solar central.
