# Infraestructura a varios niveles

En la primera fase se incorporaron los perfiles de altura y el **Túnel de les Grans Vies**. La segunda fase eleva las dos calzadas de **Giorgeta – Peris i Valero** sobre el ferrocarril y el tráfico local.

## Auditoría

### Lo que había

- Suelo plano a cota 0, salvo el cauce del Túria a −5 m. `River` resuelve sus 19 tableros y 12 rampas.
- Los importadores de calles descartaban las vías con `tunnel=yes` o `layer` negativo. No había ningún túnel para coches.
- El tráfico era bidimensional: dos vías que se cruzaban en planta siempre entraban en conflicto.

### Lo que falta respecto a OpenStreetMap

La consulta del 30 de diciembre de 2026 devuelve unos 45 tramos de túnel que no estaban en el juego.

| Paso | Situación |
| --- | --- |
| Grans Vies (Ramón y Cajal – Germanies) | **Hecho en esta fase** |
| Guillem de Castro, Peset Aleixandre, Corts Valencianes, Pérez Galdós, General Avilés, Tirso de Molina, Menéndez Pidal, Passeig de la Petxina, Primat Reig, Avinguda del Cid, Avinguda de Catalunya | Ausentes |
| Túneles de la zona de la Ciutat de les Arts y Montolivet | Ausentes |
| Mauro Guillén y Gómez Ferrer (`layer=-1`, a cielo abierto) | Ausentes |
| Paso elevado de Giorgeta – Peris i Valero (`layer=1`) | Transitable en los dos sentidos |

La etiqueta `width` no aparece en ninguno. `incline` solo está en las rampas de las Grans Vies, y `maxheight=4` en varios.

### Por qué este piloto

- Tiene `tunnel`, `layer`, `incline` y `maxheight` en el mapa, y rampas medibles en el modelo del terreno.
- Hay un cruce real a distinto nivel: 11 vías de tren pasan por encima.
- Sus rampas no chocan con calles, edificios ni árboles del juego. Peset Aleixandre y Guillem de Castro sí tienen calles dibujadas sobre ellas.

## Qué es dato y qué es estimación

| Elemento | Procedencia |
| --- | --- |
| Trazado de los dos sentidos, longitud cubierta, carriles, velocidad | OpenStreetMap |
| Límite de altura de 4 m, solo en el sentido Ramón y Cajal → Germanies | OpenStreetMap (`maxheight`) |
| Perfil de las rampas | Medido en el MDT del IGN (cobertura `Elevacion25830_2`, malla servida de unos 5 m) y ajustado a rectas |
| Cota del tramo cubierto (−5,5 m) | **Estimada:** prolonga la de las bocas; el MDT no ve bajo el techo |
| Ancho entre muros (6,4 m), posición de los carriles, grosor del techo | **Estimado** |
| Alicatado, franja azul, luminarias, captafaros, bordillos, pretiles | **Diseño visual**, no reproduce el interior real |

| Sentido | Longitud | Cubierto | Pendiente máxima | Error medio cuadrático frente al MDT |
| --- | --- | --- | --- | --- |
| Ramón y Cajal → Germanies | 567 m | 125 m | 5,9 % | 0,25 m |
| Germanies → Ramón y Cajal | 535 m | 119 m | 5,3 % | 0,23 m |

Atribución: © colaboradores de OpenStreetMap (ODbL); obra derivada de MDT CC-BY 4.0 scne.es.

## Decisiones

- **Perfil reutilizable.** `Profile` recibe pares de distancia y cota y los une con curvas verticales. Sirve igual para túneles y para pasos elevados.
- **Cruzarse no es conectarse.** Dos vías solo interactúan si las separan menos de 2,5 m de altura (`apart`). La regla es la misma en tráfico, policía, choques, explosiones y pasos a nivel del tren.
- **Los tramos nuevos se añaden al final.** Los 6 627 anteriores conservan número, trazado y datos; solo tres ganan una salida. No se ha regenerado el mapa. Una prueba compara la huella de la red anterior.
- **Física sin colisionadores nuevos.** Los túneles responden a las mismas preguntas que el cauce: altura, empuje de los muros y línea de visión. Por eso no cambian las simulaciones de Rapier ni los puentes del Túria.
- **Luz calculada en el material.** Las luminarias no son luces de la escena; su coste no depende de cuántas haya.
- **Exposición gradual.** El ojo tarda unos 0,8 s en adaptarse a la oscuridad y 0,45 s en volver a la luz.
- **Partidas e historia intactas.** No cambian el formato de guardado ni el guion. Si el túnel es el camino más corto, una ruta puede pasar por él.

## Archivos

| Archivo | Cambio |
| --- | --- |
| `src/geo/profile.ts` | Nuevo. Perfiles, separación entre niveles y lectura de etiquetas de OSM |
| `src/geo/underpass.ts`, `underpasses.json` | Nuevos. Geometría y consultas de los pasos inferiores, y sus datos |
| `src/view/underpass.ts` | Nuevo. Dibujo por sectores, luminarias, señal y adaptación del ojo |
| `scripts/import-underpass.ts` | Nuevo. `npm run import:underpass` |
| `tests/underpass.test.mjs` | Nuevo. 14 pruebas |
| `src/geo/roads.json`, `roads.ts`, `city.ts` | Dos tramos más; calles que continúan en una rampa |
| `src/traffic/*`, `src/rail/railway.ts` | Altura en carriles, coches, policía y pasos a nivel |
| `src/physics/town.ts`, `src/mission/world.ts` | Suelo, muros y visión bajo la calle |
| `src/view/chase.ts`, `orbit.ts`, `operator.ts` | Cámara bajo techo |
| `src/view/cars.ts`, `city.ts`, `effects.ts`, `lamps.ts`, `road-detail.ts`, `sky.ts` | Coches inclinados, flechas de ruta, humo, farolas, aceras y exposición |
| `src/main.ts`, `index.html`, `package.json` | Montaje, atribución y orden de importación |
| `tests/network.test.mjs`, `tests/support/*` | Las pruebas anteriores usan la red con túneles |

## Recorrer el túnel

En el menú de inicio elige el sentido de **Túnel de les Grans Vies**. También se puede abrir directamente con `?mission=nord&vehicle=car&grans-vies=germanies` o `?mission=nord&vehicle=car&grans-vies=ramon-y-cajal`. El coche aparece en el carril derecho antes de la rampa. Estas opciones pertenecen al modo libre.

## Paso elevado de Giorgeta

En el menú de inicio elige **Hacia Peris i Valero** desde el oeste o **Hacia Giorgeta** desde el este. Los enlaces directos son `?mission=nord&vehicle=car&giorgeta=peris` y `?mission=nord&vehicle=car&giorgeta=giorgeta`. Los dos dejan el coche al pie de la rampa en modo libre.

- La planta se toma de las dos calzadas de OpenStreetMap ya incluidas en el juego. La [reseña histórica con las dimensiones publicadas en 1972](https://valenciablancoynegro.blogspot.com/2023/04/el-paso-elevado-peris-y-valero-giorgeta.html) indica 620 m de longitud total, 350 m de rampas en conjunto y 18 m de ancho. En el modelo se ensanchan los accesos para acomodar los carriles del mapa.
- Se han estimado la altura de 8,4 m, dos rampas iguales de 175 m, el espesor de 1,05 m y la colocación de las once pilas. El gálibo de la losa sobre las rutas ferroviarias es de 7,35 m en el modelo. Las luminarias, las barreras y los acabados son de diseño propio.
- `src/geo/flyover.ts` identifica los extremos por coordenadas y recorre los enlaces existentes. El mismo perfil guía a vehículos, cámara, proyectiles y malla. El cruce en planta conserva su índice en la red, pero los giros separados en altura dejan de bloquearse mutuamente. La representación plana de esas calzadas se retira de la escena.
- No hay un paso de importación adicional. Si cambian las conexiones o la ubicación de los extremos, se omite la elevación y falla la prueba de continuidad. Al actualizar la cartografía conviene revisar también la distancia entre pilas, vías y calles laterales.
- `node --test tests/flyover.test.mjs` prueba la conducción desde ambos accesos, los vehículos autónomos, las dos alturas, las colisiones, las rutas, las vías, los efectos y la geometría. `tests/rail.test.mjs` comprueba el espacio de paso por debajo del tablero en todas las líneas de superficie.

## Volver a importar

- `npm run import:roads` integra las calzadas de `underpasses.json` al final de la red. Con un extracto local de calles (`--input`) tampoco hace falta descargar de nuevo el modelo de elevaciones.
- `npm run import:underpass` actualiza los perfiles y las características de cada sentido. La velocidad se guarda en km/h junto al nombre de la calle.
- Ambos comandos usan `scripts/road-network.ts` para enlazar las bocas y calcular los conflictos. Si una entrada o salida no tiene un cruce inequívoco, el proceso falla antes de escribir la red. Si cambia el número de calles, el juego comprueba el trazado antes de reasignar el perfil a su nuevo índice.
- `node --test tests/road-import.test.mjs` reconstruye la red a partir de la superficie y comprueba la coincidencia con la versión guardada, la repetición sin duplicados y los errores de conexión.

## Limitaciones

- Los demás túneles y pasos elevados de la tabla siguen sin existir o a nivel.
- Los enlaces internos del paso elevado siguen su perfil. Las bocas del túnel conectan a nivel de calle y todavía no hay ramales subterráneos.
- La grúa y la excavadora requieren suelo plano y se usan a nivel de calle.
- Desde el túnel no se puede dañar nada de la superficie.
- No se ha encontrado una fuente pública con la sección interior del túnel. Las medidas estimadas deben corregirse si aparece.

## Validación inicial del túnel

- `npm test`: 233 de 233 pruebas (219 anteriores y 14 nuevas), ejecutadas en cuatro grupos simultáneos. TypeScript y `npm run build`, correctos.
- Las pruebas nuevas cubren los cruces a distinta altura, la continuidad de las rampas, la conducción completa por los dos sentidos, los choques con muros y coches, el tráfico simultáneo en los dos niveles, las rutas, los trenes que pasan por encima y la red anterior.
- Edge sin ventana, 1280 × 720, Node 24.15.0 en Windows: capturas de rampas, boca, interior y superficie de día en Alta y de noche en Baja. La historia nueva arranca sin errores.
- Coste del túnel en una sola medición desde la rampa, sin tráfico ni trenes:

| Calidad | Llamadas de dibujo | Triángulos | Tiempo por cuadro |
| --- | --- | --- | --- |
| Baja, noche | 109 → 135 | 132 000 → 138 000 | 18,4 → 21,2 ms |
| Alta, día | 187 → 217 | 521 000 → 527 000 | 33,3 → 33,0 ms |

- **Pendiente:** probarlo en un equipo con GPU integrada, conducirlo a mano y revisar partidas guardadas reales. En el navegador, el coche se colocó en cada punto; el recorrido continuo solo lo hacen las pruebas automáticas.
