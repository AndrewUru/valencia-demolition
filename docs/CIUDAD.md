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
- **Estimado:** fachadas, colores, tejados, anchura de muchas calles y forma de los árboles. Las fachadas no representan las reales.
- El terreno es plano: no hay cauce hundido, túneles ni pasos elevados, y los puentes corrientes sobre el Túria se dibujan a ras de suelo.

## Comportamiento

Los edificios corrientes son sólidos: hay que rodearlos o sobrevolarlos, y detienen los disparos. No se pueden derribar. Los árboles caen al paso de las máquinas. No hay tráfico ni personas.
