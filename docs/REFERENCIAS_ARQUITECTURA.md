# Referencias arquitectónicas para la misión

## Hemisfèric

- [Informe de obra de OHLA, con fotografías y planos](https://media.ohla-group.com/wp-content/uploads/2022/11/17135520/Tecno-35-Septiembre-1999.-LHemisferic.-Valencia.pdf): describe la envolvente exterior de unos 100 m de longitud y 55 m de anchura, la cúpula interior de 30 m de diámetro y la pantalla de 24 m. Es una referencia constructiva y visual, no una licencia para incorporar sus fotografías al juego.
- [Documentación arquitectónica de la Université Laval](https://arc.faaad.ulaval.ca/files/arc/Santiago-Calatrava_Valence.pdf): incluye fotografías de obra, esquemas, planta y secciones; cita 110 × 55,5 m para el conjunto. No debe mezclarse esa longitud con los 100 m de la envolvente sin comprobar qué elementos mide cada fuente.
- [La Ciutat: descripción del Hemisfèric](https://cac.es/en/hemisferic/): identifica la cubierta ovoide, la sala esférica y el lago ornamental.
- [Vista lateral en Wikimedia Commons](https://commons.wikimedia.org/wiki/File:L%27Hemisf%C3%A8ric_(Valencia)_01.jpg): referencia fotográfica de Blanca García Gil. Consultar la licencia de la ficha antes de reutilizar la imagen; no se distribuye con el juego.

- [Via Arquitectura, ficha 07-054](https://via-arquitectura.net/07/07-054.htm): da 32 m de diámetro para la cáscara de hormigón de la cúpula, describe la orientación este-oeste y los estanques al norte y al sur.

### Medidas del modelo

El modelo está en metros (`src/mission/hemisferic.ts`). «Publicada» indica una cifra de una fuente; «medida sobre plano», una cota obtenida escalando los dibujos reproducidos en el estudio de Laval, con un margen aproximado de ±1 m; «estimada», una decisión sin fuente.

| Elemento | Valor | Origen |
| --- | --- | --- |
| Envolvente | 100 × 55 m | Publicada (OHLA). La planta de la figura 26 tiene una proporción de 0,54: encaja con 100 × 55 (0,55) y no con 110 × 55,5 (0,50) |
| Cúpula exterior | 32 m | Publicada (Via Arquitectura) y coherente con la sección de la figura 37. Los 30 m de OHLA podrían ser el diámetro interior; está sin confirmar |
| Altura de la cubierta cerrada | 25 m | Medida sobre plano (figura 26) |
| Borde de la cubierta opaca en el centro | a 13,6 m del eje y 20 m de altura | Medida sobre plano |
| Arco inferior, entre parasoles y cancelas | a 22,3 m del eje y 11,7 m de altura | Medida sobre plano |
| Tramo acristalado | 73 m de los 100 | Medida sobre plano |
| Perfil longitudinal parabólico | — | Aproximación contrastada en dos puntos del alzado |
| Espesores, sección de arcos y puntales, número de paños | — | Estimados |

No se han modelado los parasoles abiertos, las marquesinas de acceso, los niveles bajo rasante ni la abertura inferior de la cúpula. El informe de OHLA no pudo volver a consultarse en esta revisión porque el certificado de su servidor había caducado; sus cifras proceden de la recopilación anterior.

## Pont de l'Assut de l'Or

- [La Casa de la Arquitectura: ficha y galería](https://lacasadelaarquitectura.es/recurso/pont-lassut-de-lor/75c95220-1b06-4590-bae0-af124eea2029): identifica un tablero de 180 m, anchura variable de 35,5 a 39,2 m y un pilón curvo inclinado. Las fotografías se usan como referencia, no se incorporan al juego.
- [Ayuntamiento de València: datos del puente](https://www.valencia.es/es/-/jgl-adjudica-reparaci%C3%B3n-puente-assut-de-l-or-val%C3%A8ncia): documenta 29 tirantes en un plano central y 117 m de pilono sobre el tablero. El alcance del tablero, la altura respecto al terreno y la longitud total de la infraestructura no son la misma medida.

- Viñuela Rueda y Martínez Salcedo, «Pont de l'Assut de l'Or (Puente de Serrería), Valencia», *Hormigón y Acero* 60 (254), 2009, pp. 7-27 ([ficha en Structurae](https://structurae.net/en/literature/journal-article/pont-de-l-assut-de-l-or-puente-de-serreria-valencia)). Referencia técnica principal. Solo se han consultado extractos mediante un buscador: luz de 160 m, 20 m más de tablero tras el pilono, ancho máximo junto a él y 4 tirantes de retenida. **Pendiente de leer completa**, porque debería resolver las estimaciones de la tabla.

### Medidas del modelo

El modelo está en metros (`src/mission/assut.ts`).

| Elemento | Valor | Origen |
| --- | --- | --- |
| Tablero | 180 m (160 + 20) | Publicada |
| Anchura | de 35,5 a 39,2 m | Publicada. La variación lineal es una aproximación |
| Pilono sobre el tablero | 117 m | Publicada (Ayuntamiento). La Casa de la Arquitectura cita 118,6 m sin indicar desde dónde se mide |
| Tirantes | 29 en el plano central y 4 de retenida | Publicada. Los puntos de anclaje son estimados |
| Juntas de dilatación del tablero | separadas 180 m; pilono a 20 m de la sur | Medida en ortofoto; coincide con lo publicado |
| Altura del tablero sobre la explanada | 11 m | Estimada con la sombra del borde en la ortofoto, ±2 m |
| Canto del tablero | 2,6 m | Estimada |
| Desplome del pilono en coronación | 62 m | Estimada. La sombra solo es compatible con una altura solar posible a partir de unos 58 m |
| Curva del pilono | — | Estimada: sale a unos 45° y se endereza, según fotografía |
| Anclajes de las retenidas | a 67 m de la base del pilono, separados 6 m | Medida en ortofoto, ±2 m |
| Coronación de los anclajes de retenida | 9 m sobre la rampa sur | Estimada |
| Primer tirante | a 6,5 m de la junta norte | Medida en ortofoto |
| Secciones, estribos, barandillas y carriles | — | Estimadas |

### Accesos y plazas

| Elemento | Valor | Origen |
| --- | --- | --- |
| Accesos norte y sur | 97 y 72 m desde las juntas | Contorno de OSM. Prolongan la recta del tablero con menos de 2 m de desvío |
| Anchura en los extremos | 34,6 m al norte y 37,4 m al sur | Medida sobre el contorno de OSM |
| Rasante de los accesos | de 11 a 0,3 m | **Adaptación al terreno plano del juego**, no la rasante real |
| Vanos, muros de apoyo y rampas macizas | 6 vanos al norte y 4 al sur | Estimados |
| Plazas | isletas de 42 m de radio y calzada hasta 71 m | Centro de OSM y radios medidos en ortofoto, ±2 m |
| Aqua Multiespacio | torre de 95 m y volúmenes por plantas | OSM. [Wikipedia](https://en.wikipedia.org/wiki/Aqua_Multiespacio) da también 95 m; [CTBUH](https://www.skyscrapercenter.com/building/aqua-multiespacio/38924), 99 m |
| Centro Comercial El Saler y El Corte Inglés | contorno de OSM; 13 y 27 m de altura | Alturas estimadas, sin fuente |
| Resto de edificios | 3,3 m por planta, o 20 m si OSM no indica plantas | Aproximación |
| Fachadas, rótulos, jardinería, arbolado y carriles | — | Orientativos |

## Pont de Montolivet

- [Montolivet Bridge en Wikipedia](https://en.wikipedia.org/wiki/Montolivet_Bridge): dos puentes unidos en un estribo con escaleras. El norte, recto, de Fernández Ordóñez, tiene vigas acarteladas sobre columnas rectangulares dobles. El sur, curvo, de Calatrava, tiene dos puntos de apoyo por calzada. Cita unos 41 m de anchura total.
- [Manchester History: El pont de Montolivet](https://manchesterhistory.net/architecture/1980/pontdemontolivet.html): fotografías de los apoyos en V, el estribo y las barandillas. Solo como referencia.

| Elemento | Valor | Origen |
| --- | --- | --- |
| Trazado y anchura de las cuatro calzadas | — | Contornos de OSM (ODbL); 41 m de ancho total, como la cifra publicada |
| Dos apoyos en V por calzada al sur, a los lados del paseo | — | Publicado y visible en fotografías. Su distancia al eje, 13 m, es estimada |
| Altura del tablero | 7 m | Estimada con la sombra en la ortofoto, ±2 m |
| Seis vanos al norte | — | Estimado |
| Cantos, secciones y forma de las patas | — | Estimados según fotografías |

## Posición relativa de los elementos

- **[OpenStreetMap](https://www.openstreetmap.org/copyright)** (ODbL 1.0): contornos de edificios, puentes, estanques y jardines. `node scripts/import-arts.ts` descarga el recinto con la API oficial y escribe `src/geo/arts.json`, que conserva la atribución y la licencia. Con `--input` usa un extracto ya descargado.
- **[PNOA de máxima actualidad](https://www.ign.es/web/ign/portal/ide-area-nodo-ide-ign)**, servicio WMS `https://www.ign.es/wms-inspire/pnoa-ma` del Instituto Geográfico Nacional (CC BY 4.0, scne.es): ortofoto usada para medir. La imagen no se distribuye con el juego; las posiciones de árboles medidas en ella (`src/geo/crowns.json`) sí, como obra derivada de PNOA CC-BY 4.0 scne.es. Los elementos altos aparecen desplazados por la perspectiva de la toma, así que solo se han medido directamente puntos a nivel del suelo o del tablero.

Sistema de coordenadas del complejo: metros, origen en el centro del Hemisfèric (39,45668 N, 0,35388 O), X hacia el sureste siguiendo el eje principal, girado 41° respecto al este, y Z hacia el suroeste.

| Elemento | Centro aproximado (X, Z) | Extensión |
| --- | --- | --- |
| Palau de les Arts | −231, 1 | 177 × 88 m |
| Pont de Montolivet | −147, −94 | 338 m entre extremos |
| Hemisfèric | 0, 0 | 100,7 × 47,5 m en OSM; la ortofoto da unos 100 × 56 m |
| Museu de les Ciències | 210, −56 | 203 × 85 m |
| Umbracle | 106, 107 | 270 × 36 m |
| Pont de l'Assut de l'Or | 411, −65 (tablero atirantado) | 180 m; 346 m con accesos |
| Àgora | 470, −3 | 66 × 104 m |

OSM confirma además las esquinas de los puntales del Hemisfèric: a unos 36 m del centro y 13,7 m del eje, frente a los 36,5 y 12,3 m del modelo. Hay dos pasarelas peatonales junto al museo que todavía no se han inventariado como objetivos.

## Museu de les Ciències

- [CAC, Información general, sección 4.2.2, página numerada 13](https://servicios.cac.es/portalocupacio/documentos/temarios_ext/informacion_gral_cacsa.pdf): publica 220 m de longitud, 80 m de anchura y 55 m de altura. No especifica el contorno exacto al que se refieren largo y ancho.
- [Via Arquitectura, ficha 07-050](https://via-arquitectura.net/07/07-050.htm): repetición de una sección transversal, vidrio al norte, fachada sur opaca, contrafuertes en los testeros y cinco árboles de hormigón. Publica **54 m** de altura, frente a los 55 m de CAC; diferencia pendiente de resolver. El modelo adopta 55 m.
- Referencias visuales de esa ficha: [sección transversal](https://via-arquitectura.net/07/050/050-09.jpg), [alzado oeste](https://via-arquitectura.net/07/050/050-03.jpg), [detalle de cubierta y arquería](https://via-arquitectura.net/07/050/050-04.jpg) y [fachada norte nocturna](https://via-arquitectura.net/07/050/050-02.jpg). La sección disponible mide solo 350 × 177 píxeles y no proporciona cotas legibles suficientes. Sirve para interpretar la forma, **no para certificar el perfil modelado**.
- [Tesis en RiuNet, UPV, identificador 10251/12085](https://riunet.upv.es/handle/10251/12085): consulta completa pendiente. La descarga anterior solo devolvía una página y el acceso web de esta revisión no permitió recuperar el documento. No se le atribuyen cotas nuevas.

### Medidas y decisiones del modelo

- [Wikimedia Commons, Museo de las Ciencias Príncipe Felipe](https://commons.wikimedia.org/wiki/Category:Museo_de_las_Ciencias_Pr%C3%ADncipe_Felipe): fotografías de fachadas y testeros, usadas solo como referencia visual.

`src/mission/museu.ts`, en metros. Las alturas y fondos se han escalado sobre los dibujos de Via Arquitectura haciendo coincidir la cumbre con 55 m. Son imágenes pequeñas y sin cotas: el error estimado es de alrededor de un metro, y **no certifican el perfil**. En la ortofoto, los puntos altos aparecen desplazados hacia el sur; por eso la cubierta del modelo queda más al norte que en la imagen.

| Elemento | Valor del modelo | Origen / precisión |
| --- | --- | --- |
| Altura máxima | 55 m, en los picos del borde norte | Publicada por CAC; Via Arquitectura da 54 m |
| Longitud de cubierta | X 103,5…316,5 (213 m) | Medida sobre PNOA y OSM |
| Perfil de cubierta | De 33 m (Z −25) a 55 m (Z −76) | Escalado de la sección y del alzado oeste |
| Ritmo longitudinal | 21 módulos de 10,14 m | Contados y medidos en la ortofoto |
| Cortina de vidrio norte | De Z −96 y 8,4 m a Z −80 y 44 m, con remate curvo | Escalada de la sección; plegado aproximado |
| Terraza norte | X 88…331; Z −113,5…−78; a 8,4 m | Planta de la ortofoto; altura de la sección |
| Marquesina sur | A 17,2 m, hasta Z 3 | Altura de la sección; planta corregida por la inclinación |
| Escaleras sur | X 110…120 y 301…311, hasta Z 42 | Medidas sobre PNOA |
| Púas del alero sur | Punta a 37 m, Z −15,6 | Escaladas de la sección |
| Testeros | Cinco parejas de puntales con pies a 5…13,5 m del borde | Nudos del alzado oeste; pies medidos en la ortofoto. El testero este se modela como simétrico |
| Árboles interiores | Cinco | Número publicado; posición y ramas estimadas |
| Plataformas interiores | A 7,4 y 16,8 m | Alturas de la sección; reparto simplificado |
| Grosores y apoyos | Varios | Estimados para el juego |

Los 220 × 80 m publicados no se han impuesto a una envolvente diferente: el modelo abarca unos 238 m incluyendo los contrafuertes y unos 97 m incluyendo el vidrio y la arquería. La delimitación que explica esas diferencias queda pendiente. Tampoco se verificaron los espesores, la modulación exacta de carpinterías, las aberturas de los testeros ni las conexiones entre vidrio y cubierta. Se han simplificado los arcos, forjados y detalles de fachada para limitar el modelo a 188 piezas. El grafo de apoyos es una regla de demolición del juego, no un análisis estructural del edificio real.

### Uso y licencias

La sección, alzados y fotos se consultan como referencia; no se incorporan como texturas ni archivos al juego. La documentación consultada no se trata como una licencia de redistribución de imágenes. PNOA: CC BY 4.0, scne.es, solo usado para mediciones. La cartografía OSM conserva su atribución ODbL en la pantalla de inicio, carga y menú. La geometría procedimental se genera en el proyecto.

## Palau de les Arts

- [Santiago Calatrava, «El Palacio de las Artes. Campus de las Artes Escénicas», *Informes de la Construcción* 52 (469-470), 2000](https://informesdelaconstruccion.revistas.csic.es/index.php/informesdelaconstruccion/article/download/689/774/1229). Referencia principal: alzados, planta de cubiertas, sección longitudinal y dos transversales con barra de escala. Es el proyecto anterior a la obra, así que puede diferir de lo construido.
- [Les Arts, web oficial](https://www.lesarts.com/en/the-building-and-how-to-get-there.html): 75 m de altura. No indica desde qué nivel.
- [Arquitectura Viva](https://arquitecturaviva.com/obras/38491): pluma de 230 m de longitud y más de 70 m de altura, con un apoyo en un extremo y otro intermedio. La sitúa en el extremo este; el artículo de Calatrava y los planos la apoyan en el oeste, que es lo modelado.
- [J. M. Hernández, Ópera de Valencia](https://www.jmhdezhdez.com/2011/04/opera-valencia-calatrava-palacio-artes.html): envolvente de 163 × 87 m. Fuente secundaria.

### Medidas y decisiones del modelo

`src/mission/palau.ts`, en metros. La lectura de los dibujos tiene un margen aproximado de ±3 %.

| Elemento | Valor del modelo | Origen / precisión |
| --- | --- | --- |
| Anchura en el arranque de las cáscaras | 87 m | Publicada; las secciones dan 87-89 m y OSM 88,5 m |
| Longitud de las cáscaras | 168 m | Medida sobre alzado (167 m). Publicados 163 m; el contorno OSM da 177 m, desplazado por la altura de las puntas |
| Altura máxima | 70 m sobre el nivel de los estanques | Publicada como «más de 70 m». Los planos dan 64-69 m y la web oficial 75 m: diferencia sin resolver |
| Pluma: apoyo oeste, extremo este y curva | a 119 m y 86 m del centro; coronación del nervio a 66 m | Medida sobre alzado. Su desarrollo ronda los 230 m publicados |
| Alas de la pluma | 13,6 m a cada lado | Medida sobre sección. La inclinación es estimada |
| Borde superior e inferior de las cáscaras | cota 58,5 m en el centro y 25 m en las puntas | Medida sobre alzado y sección |
| Hueco romboidal | 83 × 51 m, centrado a 28,4 m | Medida sobre alzado; la ortofoto coincide en la longitud. El redondeo es aproximado |
| Abombamiento de las cáscaras | 8,5 m | Medida sobre sección transversal en el centro; estimada en el resto |
| Torre escénica | 21 × 26,4 × 54,5 m | Medida sobre sección |
| Cubierta principal, galería y casco | cotas 23,6 y 8 m | Medidas sobre sección; planta lenticular aproximada |
| Terrazas, salas, costillas, pasarela, perforaciones y espesores | — | Estimados |

El edificio se modela simétrico y alineado con el eje del complejo. No se han modelado los niveles bajo rasante, los balcones de las puntas, las escaleras ni los interiores de las salas. La sujeción de las cáscaras a la cubierta mediante costillas y su reparto en paños son reglas de demolición del juego.

## Àgora (CaixaForum València)

- [OpenStreetMap](https://www.openstreetmap.org/way/37523471) (ODbL) y ortofoto PNOA (CC BY 4.0, scne.es): planta de 103,5 × 66 m entre las dos puntas.
- [Wikipedia, L'Àgora](https://en.wikipedia.org/wiki/L%27%C3%80gora): 70 m de altura y planta de 88 × 66 m. La longitud no coincide con la cartografía; se adopta la medida en planta.
- [Arquitectura Viva](https://arquitecturaviva.com/articles/caixaforum-valencia): 80 m de altura. Otras fuentes citan entre 70 y 85 m, según se cuenten o no las lamas abiertas; diferencia sin resolver.
- [Structurae](https://structurae.net/structures/l-agora): lamas articuladas en un arco fijo y otro móvil. Solo se ha consultado el resumen del buscador; la página no permitió el acceso.
- Fotografías de [Wikimedia Commons, categoría L'Àgora](https://commons.wikimedia.org/wiki/Category:L%27%C3%80gora): solo como referencia visual, no se distribuyen con el juego.

### Medidas y decisiones del modelo

`src/mission/agora.ts`, en metros.

| Elemento | Valor del modelo | Origen / precisión |
| --- | --- | --- |
| Longitud y anchura | 103,5 × 66 m | Medidas en OSM y ortofoto; el contorno del modelo queda a menos de 3 m del de OSM |
| Altura máxima | 70 m | Publicada, con las lamas cerradas |
| Arcos blancos | 50 m de altura, a 17,7 m del eje en el centro | Leídos en una fotografía frontal, a escala con los 70 m; la ortofoto coincide en la separación |
| Final del lucernario y remate de las proas | a 41 m del centro, cota 44 m | Ortofoto y fotografía frontal; aproximado |
| Zócalo de vidrio | hasta 6,5 m en el centro, nulo en las puntas | Estimado sobre fotografías |
| Nervios | 49 por flanco | Las fuentes hablan de 49 costillas sin precisar el reparto; el paso concuerda con la ortofoto |
| Pilares, espesores, lamas y colores | — | Estimados |
| Salas y auditorio | Cuatro cilindros y una plataforma | Simplificación; no reproducen el interior de CaixaForum |

El edificio se modela simétrico. No se han modelado el movimiento de las lamas, los accesos ni la estructura interior de acero.

## Ajuntament de València

Fuentes: [folleto municipal de la Casa Consistorial](https://www.valencia.es/documents/d/guest/folleto-casa-consistorial-turismo-cast) y contorno de OpenStreetMap (relación 11174923). Las fotografías de Wikimedia Commons y la ortofoto PNOA (CC BY 4.0, scne.es) solo se han usado para medir y contrastar.

| Elemento | Valor del modelo | Origen / precisión |
| --- | --- | --- |
| Fachada | 88 m | Publicada |
| Planta, patios y cuerpo central | — | OpenStreetMap, simplificados en alas rectas |
| Cornisa y pabellones | 17,8 y 25,8 m | Estimadas por perspectiva en dos fotografías, ±1-2 m |
| Torre del reloj | 45 m de piedra y 57 m con la aguja | Estimada del mismo modo. No se ha encontrado una altura publicada |
| Cúpulas laterales | 39,3 m | Estimada del mismo modo |
| Huecos, balcón, escudo, estatuas y colores | — | Estimados sobre fotografías; esculturas simplificadas |

## Plaça de l'Ajuntament

| Elemento | Valor del modelo | Origen / precisión |
| --- | --- | --- |
| Fuente | 20 m de diámetro y tazas concéntricas | Diámetro publicado por [Valencia Plaza](https://valenciaplaza.com/valenciaplaza/la-historia-en-las-entranas-de-la-fuente-del-ayuntamiento-diseno-ingenieria-y-evolucion). Alturas, número de chorros y su alcance, estimados |
| Quioscos, céspedes y contornos de edificios | 13 puestos | OpenStreetMap; aspecto según fotografías |
| Pavimentos, arbolado y anillos de la fuente | — | Leídos sobre la ortofoto PNOA |
| Monumento a Francesc de Vinatea | Unos 10 m | Estimado; figura simplificada |
| Farolas y bancos | 31 y 10 | Modelo según fotografías; posiciones aproximadas |
| Edificios que rodean la plaza | 18 fachadas, de 21 a 35,5 m sin remates | Contorno de OpenStreetMap; alturas, número de plantas, huecos y remates estimados sobre fotografías |

El Palau de Comunicacions (Correos) lleva sus cúpulas de esquina, el arco con reloj y la torre metálica ([ficha de Visit València](https://www.visitvalencia.com/que-hacer-valencia/cultura-valenciana/monumentos-en-valencia/palacio-de-las-comunicaciones)). El mapa le daba 10,5 m; el modelo usa 21. Los edificios de alrededor son decorado: detienen las máquinas pero no se demuelen.

## Torres de Serrans

Fuentes: [Ajuntament de València](https://www.valencia.es/es/-/infociudad-torres-de-serranos) y [guía de Barceló](https://www.barcelo.com/guia-turismo/es/espana/valencia/que-ver/torres-de-serranos/). Forma y proporciones: planta y alzados de la restauración en [C. Mileto y F. Cervera, «La restauración de las Torres de Serranos», Loggia 14-15](https://polipapers.upv.es/index.php/loggia/article/download/3561/3791), y [ficha municipal de la puerta](https://www.valencia.es/documents/20142/629631/1.10+PUERTA+DE+SERRANOS_firmado.pdf/1ec0ff7b-03ad-8a58-1bf4-d8a7cb5818c3). Las fotografías de Wikimedia Commons y la ortofoto PNOA (CC BY 4.0, scne.es) solo se han usado para contrastar.

| Dato | Valor en el modelo | Procedencia |
| --- | --- | --- |
| Altura | 33,6 m hasta los remates de las escaleras; 31 m hasta las almenas | Medida sobre el alzado. Se publican 33 m |
| Escala de los planos | 0,0335 m por píxel del alzado norte | Deducida del recinto de OpenStreetMap; la ortofoto coincide en un 2-3 % |
| Cuerpo de las torres | 38,6 m de ancho y 21,1 m de fondo | Medido sobre la planta |
| Puerta | 4,2 m de luz y 6,3 m de altura | Medida sobre el alzado |
| Moldura, matacanes, cuerpo superior | A 10,2, de 17,65 a 22,7 y hasta 31 m | Medida sobre el alzado |
| Panel sobre la puerta | 11 calles, las tres centrales con arco | Contadas en el alzado de detalle |
| Cara a la ciudad | Dos salas abiertas por torre, la central y la escalera oeste | Medida sobre el alzado sur |
| Foso | 4,4 m de profundidad y talud de 3,15 m | Medido sobre los planos |

Son estimados los espesores ocultos, el interior de las bóvedas, la posición exacta de las escaleras de caracol, el despiece de los sillares y los colores. La tracería, los escudos, las gárgolas y la moldura de cabezas están simplificados. No se han modelado las rejas, los bolardos ni las estancias bajas. La esquina exterior del foso se ha recortado para no invadir la calzada estimada.

En el juego los fosos detienen a los vehículos y reciben los escombros. Al ceder, parte de las hiladas se deshace para que las torres no queden en pie una vez sueltas.

## Estació del Nord

Fuentes: [ficha municipal](https://www.valencia.es/documents/20142/629631/3.04++ESTACION+DEL+NORTE_firmado.pdf/7352fe48-7254-7e00-2e8d-ae139ade0794) y alzado y sección originales de Demetrio Ribes, en dominio público en Wikimedia Commons. Las fotografías de Commons y la ortofoto PNOA (CC BY 4.0, scne.es) solo se han usado para contrastar.

| Dato | Valor en el modelo | Procedencia |
| --- | --- | --- |
| Hangar | 192,4 × 45,7 m | OpenStreetMap. La ficha publica 196 × 45 |
| Arcos | 12 m en los arranques y 22 m en la clave | Publicado |
| Número de arcos | 14, uno cada 14,7 m | Estimado |
| Fachada | 72,3 m de torre a torre | OpenStreetMap |
| Cornisa, torres y águila | 13,4, 22,6 y 22,3 m | Medidas sobre el alzado, con un margen de 1 m |

Son estimados los huecos, los edificios laterales y los colores. La cerámica, los mosaicos y las naranjas están simplificados; no se han modelado el rótulo ni el interior del vestíbulo.

## Plaça de Bous

Fuentes: [ficha municipal](https://www.valencia.es/documents/20142/629631/2.02+PLAZA+DE+TOROS_firmado.pdf/75cf25b4-b85f-b6b5-ae00-c21f22621d91), [Visit València](https://www.visitvalencia.com/que-hacer-valencia/cultura-valenciana/monumentos-en-valencia/plaza-toros) y [guía de Barceló](https://www.barcelo.com/guia-turismo/es/espana/valencia/que-ver/plaza-de-toros-de-valencia/).

| Dato | Valor en el modelo | Procedencia |
| --- | --- | --- |
| Lados, arcos y ruedo | 48, 384 y 52 m | Publicado |
| Diámetro exterior | 97,6 m | OpenStreetMap, coincide con la ortofoto y con los 98 m de Barceló. La ficha da 108, que no caben en el solar |
| Altura | 17,6 m | La ficha dice más de 17 |
| Alturas de planta, gradas, palcos y cubierta | — | Estimadas sobre fotografías |

El entorno añade el pavimento de la explanada, dos farolas monumentales, la estatua de un torero y siete fachadas de la zona, entre ellas La Unió i el Fènix, el antic Cine Capitol y la Casa Judía. Los contornos son de OpenStreetMap; las alturas, los huecos, las posiciones del mobiliario y la figura, estimados.

## Mestalla

Planta y rampas de OpenStreetMap; [campo de 105 × 68 m](https://football.fandom.com/wiki/Mestalla_Stadium). La altura de 37 m, las gradas, la cubierta y los colores de asientos son estimados: no se ha encontrado una altura publicada.

## Nou Mestalla

Fuentes: [Valencia CF, explicaciones técnicas](https://www.valenciacf.com/en-technical-explanations-of-the-new-stadium-2022-06-23) y [StadiumDB](https://stadiumdb.com/constructions/esp/nou_mestalla). Se representa terminado, aunque sigue en obras. Los 50 pilares de 38 m son publicados y la planta procede de OpenStreetMap. La altura total, la sección de las gradas, las lamas y la cubierta son estimadas.

## Puentes del Túria

El contorno de todos procede de OpenStreetMap. Solo se han contrastado los de esta tabla.

| Puente | Dato utilizado | Fuente |
| --- | --- | --- |
| Serrans | 9 arcos | [Víctor Yepes, UPV](https://victoryepes.blogs.upv.es/wp-content/uploads/2020/12/El-Puente-de-Serranos-sobre-el-viejo-cauce-del-Turia-en-Valencia.pdf) y [Cultural València](https://cultural.valencia.es/en/?p=143188) |
| Trinitat | 10 arcos; 158 m publicados | [Víctor Yepes, UPV](https://victoryepes.blogs.upv.es/wp-content/uploads/2020/07/El-Puente-de-la-Trinidad.pdf) |
| Real | 10 arcos | [Víctor Yepes, UPV](https://victoryepes.blogs.upv.es/wp-content/uploads/2020/06/El-Puente-del-Real-sobre-el-viejo-cauce-del-Turia-en-Valencia.pdf) |
| Mar | 10 arcos; 160 m publicados | [Víctor Yepes, UPV](https://victoryepes.blogs.upv.es/wp-content/uploads/2022/07/El-Puente-del-Mar-sobre-el-viejo-cauce-del-Turia-en-Valencia.pdf) |
| Sant Josep | 13 arcos | [Víctor Yepes, UPV](https://victoryepes.blogs.upv.es/wp-content/uploads/2024/01/Puente-de-San-Jose.pdf) |
| Exposició | Arco de 14 m inclinado 70°; 131 m de largo y 26 m de ancho publicados | [Ajuntament de València](https://www.valencia.es/es/-/infociudad-pont-de-l-exposici%C3%93) |

El juego ajusta cada puente a la distancia entre sus muros, por lo que la longitud puede variar respecto a la publicada: 149 m en la Trinitat, 157 en el Mar y 150 en l'Exposició. La luz es igual en todos los arcos de un puente. Las bóvedas, los tajamares y el lado hacia el que se inclina el arco de l'Exposició son estimados. No se han modelado escaleras, casilicios ni estatuas.
