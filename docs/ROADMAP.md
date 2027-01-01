# Plan de desarrollo

| Hito | Alcance | Estado |
| --- | --- | --- |
| 1 | Física de demolición, grúa y excavadora | Hecho |
| 2 | Ciutat de les Arts: seis monumentos, jardines, agua y arbolado | Hecho |
| 3 | Arsenal: tanque, torreta y helicóptero | Hecho |
| 4 | Ciudad abierta: calles reales, edificios sólidos, mapa y cuatro monumentos más | Hecho; pendiente de prueba larga por el jugador |
| 5 | Prototipo de tráfico en Serrans: red de carriles, 8 coches, turismo conducible y ruta hasta el cauce | Hecho; pendiente de prueba del jugador |
| 6 | Tráfico en el resto de la ciudad y conducción de Serrans a la Ciutat de les Arts | Hecho; pendiente de prueba del jugador |
| 7 | Túria con desnivel: jardín bajo las calles, puentes, muros y bajadas para vehículos | Hecho; pendiente de prueba del jugador |
| 7b | Estació del Nord, Plaça de Bous y red ferroviaria: metro, tranvía, Cercanías y AVE, con viajes a bordo | Hecho; pendiente de prueba del jugador |
| 8 | Policía y tres niveles de búsqueda | Hecho en el modo historia; pendiente de prueba del jugador |
| 9 | Modo historia «Llegar sin nada»: patinete, diez misiones, encargos y negocios | Hecho; pendiente de prueba del jugador |
| 10 | Peatones y vida urbana | Propuesto |
| 11 | Progresión, garajes y guardado | Dinero, negocios y guardado hechos; faltan garajes y sedes visibles |
| 12 | Más monumentos: Torres de Quart, Mercat Central, Micalet, Umbracle y Oceanogràfic | Propuesto |
| 13 | Modo multijugador tipo arena | Propuesto, sin confirmar |
| 14 | Iluminación: hora del día, reflejos, acabado y calidad ajustable | Hecho; pendiente de medir en el equipo del jugador |
| 15 | Fachadas con relieve, árboles con hojas y coches curvos | Hecho; pendiente de medir en el equipo del jugador |
| 16 | Repeticiones | Propuesto |
| 17 | Paso elevado de Giorgeta, reflejos de coches y faros en pendientes | Integrados en 0.5.0. Pendiente medir el rendimiento en dispositivos reales |

## Límites conocidos

- Los edificios corrientes no se pueden derribar.
- El cauce del Túria, el Túnel de les Grans Vies y el paso elevado de Giorgeta tienen desnivel. El resto del terreno es plano.
- La grúa y la excavadora no pueden bajar al cauce.
- Los trenes no se dañan ni descarrilan, y los escombros los atraviesan. Con la Estació del Nord dañada, Cercanías deja de entrar en ella.
- En las bocas de túnel el tren baja dentro de una rampa cubierta; el suelo no está perforado. Bajo tierra solo se ve el túnel de la línea en la que se viaja.
- Las líneas terminan donde acaba el mapa: Cercanías y AVE tienen una sola parada en cada trayecto.
- No se ha probado en un dispositivo táctil real.
- El rendimiento solo se ha medido en un equipo, con otros programas abiertos.
- Los demás pasos a distinto nivel siguen pendientes. Se recogen en [INFRAESTRUCTURA.md](INFRAESTRUCTURA.md).
- En algunos nudos de calles muy juntas, dos vehículos del tráfico pueden rozarse. Los sitios encontrados están en [rendimiento](PERFORMANCE.md).
- Los escombros no cortan el paso a los coches del tráfico. El turismo del jugador no muestra daños.
- En el modo libre, saltarse un semáforo no tiene consecuencias.
- Los personajes esperan en la acera, pero no caminan ni se apartan. De los negocios se ven los rótulos y los vehículos de reparto con tu color.
