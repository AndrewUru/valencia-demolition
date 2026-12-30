# Llegar sin nada

Álex llega a València a primera hora: el trabajo que le habían prometido no existe. Tiene doce euros, una mochila y el patinete de su hermana. Un cartel en la estación le lleva a Casa Amparo, en Russafa, y de repartir cenas pasa a descubrir que el Grupo Ródenas quiere vaciar la calle entera.

Personajes, empresas y hechos son inventados. Las calles son reales; los negocios situados en ellas, no.

| Personaje | Papel |
| --- | --- |
| Álex | El jugador |
| Amparo | Cocinera. Le da el primer trabajo y una familia |
| Dídac | Mecánico del carrer de Jesús. Le consigue el coche |
| Rita | Coordina repartos y acaba siendo su socia |
| Inspectora Vidal | Investiga a Ródenas al margen de unos mandos comprados |
| Ródenas | Constructor. Cree que todo tiene precio |

| | Misión | Qué ocurre | Pago |
| --- | --- | --- | --- |
| 1 | Último tren | De la estación a Casa Amparo | 20 € |
| 2 | Primer reparto | Tres pedidos en Russafa contra el reloj | 60 € |
| 3 | Arroz al punto | Arroz para doce, sin un golpe | 110 € |
| 4 | Hora punta | Cuatro entregas seguidas para quedarse la zona centro | 240 € |
| 5 | El sobre | Un sobre sin preguntas; primera persecución | 520 € |
| 6 | Cuatro ruedas | Piezas para Dídac a cambio de su turismo | 250 € |
| 7 | Turia Exprés | Catering para un congreso, ya en coche | 1.900 € |
| 8 | El señuelo | Atraer a las patrullas para que Vidal trabaje | 7.000 € |
| 9 | La otra mitad | Llevar los papeles del contable a Serrans | 24.000 € |
| 10 | La ciudad es tuya | La oferta por la calle, con toda la policía detrás | 150.000 € |

De «Sin nada» a «Dueño de la ciudad» hay siete títulos, según el valor de lo que se posee. El último gesto es comprar la torre de Ródenas.

## Añadir una misión

Cada misión es un dato de `src/story/script.ts`: quién habla, dónde empieza y una lista de etapas. Una etapa puede tener destino (`to`), prisa (`pace`, metros por segundo de media), carga frágil (`fragile`), exigir que nadie te siga (`lose`) y provocar una búsqueda al terminar (`heat`). Los lugares se definen por calle y punto aproximado; las pruebas comprueban que existen, que se llega y que caben en la calzada.
