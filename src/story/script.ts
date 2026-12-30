import type { XY } from '../geo/projection.ts'

/**
 * "Llegar sin nada". Characters, companies and events are invented. The streets are real,
 * but the businesses on them are not.
 */
export type Who = 'alex' | 'amparo' | 'didac' | 'rita' | 'vidal' | 'rodenas' | 'movil'
export const CAST: Record<Who, { name: string; role: string; color: string }> = {
  alex: { name: 'Álex', role: 'Tú', color: '#f0a800' },
  amparo: { name: 'Amparo', role: 'Casa Amparo, Russafa', color: '#d9583b' },
  didac: { name: 'Dídac', role: 'Taller del carrer de Jesús', color: '#4c8f6b' },
  rita: { name: 'Rita', role: 'Coordinadora de repartos', color: '#8a63c9' },
  vidal: { name: 'Inspectora Vidal', role: 'Delitos económicos', color: '#3f7fc4' },
  rodenas: { name: 'Ródenas', role: 'Grupo Ródenas', color: '#9a9f9f' },
  movil: { name: 'Móvil', role: 'Mensaje', color: '#5b6a70' },
}
export type Line = [Who, string]

/** Places of the story: a street, and which stretch of it. */
export type Place = { name: string; street: string; near: XY }
export const PLACES = {
  estacio: { name: 'Estació del Nord', street: 'Carrer de Xàtiva', near: [-2170, 343] },
  amparo: { name: 'Casa Amparo · Russafa', street: 'Carrer de Cadis', near: [-1473, 748] },
  taller: { name: 'Taller de Dídac', street: 'Carrer de Jesús', near: [-2561, 1285] },
  colon: { name: 'Oficinas del carrer de Colón', street: 'Carrer de Colón', near: [-2116, 251] },
  regne: { name: 'Portal del Regne de València', street: 'Avinguda del Regne de València', near: [-1448, 202] },
  notaria: { name: 'Notaría del carrer de la Pau', street: 'Carrer de la Pau', near: [-2332, -369] },
  serrans: { name: 'Azotea junto a Serrans', street: 'Carrer del Comte de Trénor', near: [-2982, -682] },
  mercat: { name: 'Obrador del carrer de Russafa', street: 'Carrer de Russafa', near: [-1797, 455] },
  sueca: { name: 'Portal del carrer de Sueca', street: 'Carrer de Sueca', near: [-1521, 874] },
  azotea: { name: 'Azotea del carrer de la Pau', street: 'Carrer de la Pau', near: [-2278, -401] },
  quart: { name: 'Portal del carrer de Quart', street: 'Carrer de Quart', near: [-3634, 488] },
  campanar: { name: 'Piso de Campanar', street: 'Avinguda de Campanar', near: [-4270, 307] },
  blasco: { name: 'Facultad de Blasco Ibáñez', street: 'Avinguda de Blasco Ibáñez', near: [-627, -1910] },
  port: { name: "Bajo de l'avinguda del Port", street: 'Avinguda del Port', near: [-1117, -650] },
  nau: { name: 'Nave de la Serradora', street: 'Carrer de la Serradora', near: [615, -1330] },
  torre: { name: 'Torre Ródenas · Corts Valencianes', street: 'Avinguda de les Corts Valencianes', near: [-5657, -349] },
  albereda: { name: "Passeig de l'Albereda · Ciutat de les Arts", street: "Passeig de l'Albereda", near: [109, -283] },
} as const satisfies Record<string, { name: string; street: string; near: readonly [number, number] }>
export type PlaceId = keyof typeof PLACES
/** Who receives in each place, if that person has something to say there. */
export const RESIDENTS: Partial<Record<PlaceId, Exclude<Who, 'alex' | 'movil'>>> = { amparo: 'amparo', taller: 'didac', colon: 'rita', notaria: 'vidal', nau: 'vidal', torre: 'rodenas' }

export type Stage = {
  /** What to do, as shown on the card. */
  text: string
  to?: PlaceId
  /** Metres per second needed on average to arrive in time, along the streets. Without it there is no hurry. */
  pace?: number
  /** Knocks spoil the load. */
  fragile?: boolean
  /** Only counts with nobody after you. Without a place, losing the police is the whole stage. */
  lose?: boolean
  /** Said, and level of search that starts, when the stage is completed. */
  say?: Line[]
  heat?: 1 | 2 | 3
}
export type Mission = {
  id: string; title: string; from: PlaceId
  /** Starts by itself, without going anywhere. */
  auto?: boolean
  intro: Line[]; stages: Stage[]; outro: Line[]
  reward: number
  /** What is received besides the money. */
  gift?: GoodId
}

export type GoodId = 'bag' | 'battery' | 'car' | 'lawyer' | 'rider' | 'depot' | 'fleet' | 'tower' | 'penthouse'
/** `after` is the number of missions that must be completed first; `income`, euros per minute of play. */
export type Good = { name: string; about: string; price: number; after: number; income?: number }
export const GOODS: Record<GoodId, Good> = {
  bag: { name: 'Mochila acolchada', about: 'Los golpes estropean la mitad.', price: 90, after: 2 },
  battery: { name: 'Batería nueva', about: 'El patinete pasa de 50 a 64 km/h.', price: 220, after: 3 },
  car: { name: 'Turismo de segunda mano', about: 'Cambia de vehículo con V.', price: 0, after: 6 },
  rider: { name: 'Contratar a Quique', about: 'Reparte por ti: 20 € por minuto.', price: 500, after: 4, income: 20 },
  lawyer: { name: 'Abogada en nómina', about: 'Multas a la mitad.', price: 1500, after: 6 },
  depot: { name: 'Nave de reparto', about: 'Tu primera sede: 150 € por minuto.', price: 4500, after: 7, income: 150 },
  fleet: { name: 'Veinte furgonetas', about: 'Turia Exprés en toda la ciudad: 700 € por minuto.', price: 16000, after: 8, income: 700 },
  tower: { name: 'Torre Ródenas', about: 'La torre cambia de nombre: 4000 € por minuto.', price: 140000, after: 10, income: 4000 },
  penthouse: { name: 'Ático en la Gran Via', about: 'Con vistas a la estación donde empezó todo.', price: 60000, after: 9 },
}

export const MISSIONS: Mission[] = [
  {
    id: 'ultimo-tren', title: 'Último tren', from: 'estacio', auto: true, reward: 20,
    intro: [
      ['movil', '07:12 · «Lo del trabajo se ha caído. No vengas.» Lo lees cuando el tren ya ha llegado a València.'],
      ['alex', 'Doce euros, una mochila y el patinete de mi hermana. Perfecto.'],
      ['movil', 'Un cartel en la estación: «Se busca repartidor. Casa Amparo, Russafa. Pagamos hoy».'],
    ],
    stages: [{ text: 'Ve a Casa Amparo, en Russafa', to: 'amparo' }],
    outro: [
      ['amparo', '¿Vienes por el cartel? ¿Con eso? Si frena, me vale.'],
      ['amparo', 'Toma veinte euros y cena. Luego hablamos de trabajo.'],
    ],
  },
  {
    id: 'primer-reparto', title: 'Primer reparto', from: 'amparo', reward: 60,
    intro: [
      ['amparo', 'Tres pedidos, tres portales. La gente perdona la lluvia, no la comida fría.'],
      ['amparo', 'Los semáforos se respetan. Si una patrulla te ve saltarte uno, la multa la pagas tú.'],
    ],
    stages: [
      { text: 'Lleva el pedido al carrer de Sueca', to: 'sueca', pace: 5 },
      { text: 'Segundo pedido: carrer de Russafa', to: 'mercat', pace: 5 },
      { text: 'Último: Regne de València', to: 'regne', pace: 5, say: [['didac', '¿Este patinete es tuyo? Suena a lata. Tengo un taller en el carrer de Jesús: cuando ahorres, te cambio la batería.']] },
    ],
    outro: [['amparo', 'Han llamado los tres. Para dar las gracias. Eso aquí no pasa nunca.']],
  },
  {
    id: 'arroz', title: 'Arroz al punto', from: 'amparo', reward: 110,
    intro: [
      ['amparo', 'Arroz para doce en una azotea del carrer de la Pau. Va en la caja, plano. PLANO.'],
      ['alex', '¿Y si pillo un bache?'],
      ['amparo', 'Entonces traes el arroz de vuelta y te lo comes tú.'],
    ],
    stages: [{ text: 'Lleva el arroz al carrer de la Pau sin golpes', to: 'azotea', pace: 5.6, fragile: true }],
    outro: [['rita', 'Llegas a tiempo y entero. Me llamo Rita, coordino repartos en media ciudad. Mañana tengo trabajo de verdad.']],
  },
  {
    id: 'hora-punta', title: 'Hora punta', from: 'colon', reward: 240,
    intro: [
      ['rita', 'Dos repartidores de baja y cuatro entregas. Quien las haga se queda con la zona centro.'],
      ['alex', '¿Y si llego tarde a una?'],
      ['rita', 'No llegues tarde a una.'],
    ],
    stages: [
      { text: 'Documentos a la notaría del carrer de la Pau', to: 'notaria', pace: 5 },
      { text: 'Una maleta a la Estació del Nord', to: 'estacio', pace: 5 },
      { text: 'Harina al obrador del carrer de Russafa', to: 'mercat', pace: 5 },
      { text: 'Vuelve al carrer de Colón', to: 'colon', pace: 5 },
    ],
    outro: [
      ['rita', 'La zona centro es tuya. Y puedes contratar a alguien: ya no vas a dar abasto.'],
      ['movil', 'Novedad: en el móvil (J) puedes contratar a Quique y buscar encargos sueltos.'],
    ],
  },
  {
    id: 'sobre', title: 'El sobre', from: 'taller', reward: 520,
    intro: [
      ['didac', 'Un cliente paga quinientos por mover un sobre. Sin preguntas. Ese es el problema.'],
      ['alex', 'Con quinientos pago tres meses de habitación.'],
      ['didac', 'Por eso te lo ofrecen a ti.'],
    ],
    stages: [
      { text: 'Recoge el sobre en el carrer de Quart', to: 'quart', heat: 1, say: [
        ['rodenas', 'Usted no me ha visto. Lleve esto a Campanar y olvide la cara.'],
        ['movil', 'Una patrulla gira la esquina. Alguien ha dado tu descripción.'],
      ] },
      { text: 'Despista a la patrulla: calles estrechas, plazas o el cauce del Túria', lose: true },
      { text: 'Entrega el sobre en Campanar', to: 'campanar', lose: true },
    ],
    outro: [
      ['alex', 'El sobre estaba abierto. Hay una lista de edificios de Russafa. Casa Amparo está la primera.'],
      ['amparo', 'Grupo Ródenas. Llevan un año comprando la calle para echarnos a todos.'],
    ],
  },
  {
    id: 'cuatro-ruedas', title: 'Cuatro ruedas', from: 'taller', reward: 250, gift: 'car',
    intro: [
      ['didac', 'Si vas a meterte con Ródenas, no va a ser en patinete.'],
      ['didac', 'Ese amarillo lleva dos años ahí. Es tuyo si me haces un recado antes.'],
    ],
    stages: [
      { text: 'Recoge las piezas en el carrer de Quart', to: 'quart', pace: 5 },
      { text: 'Vuelve al taller', to: 'taller', pace: 4.8, fragile: true },
    ],
    outro: [
      ['didac', 'Arranca a la primera. A la tercera, seguro. Cambia de vehículo con V, siempre parado.'],
      ['alex', 'Turia Exprés. Así se va a llamar.'],
    ],
  },
  {
    id: 'turia-expres', title: 'Turia Exprés', from: 'amparo', reward: 1900,
    intro: [
      ['rita', 'Tu primer contrato grande: catering para un congreso en la Ciutat de les Arts. Tres paradas y ni un minuto de sobra.'],
      ['amparo', 'Y con cuidado: mis croquetas no son ladrillos.'],
    ],
    stages: [
      { text: "Carga las bebidas en l'avinguda del Port", to: 'port', pace: 6 },
      { text: 'Recoge las mesas en la Serradora', to: 'nau', pace: 6 },
      { text: "Descarga en el passeig de l'Albereda", to: 'albereda', pace: 6, fragile: true },
    ],
    outro: [
      ['rita', 'Tres congresos más preguntan por ti. Dejo mi trabajo. ¿Tienes sitio para una socia?'],
      ['movil', 'Número oculto: «Todo el mundo tiene un precio. Dígame el suyo. R.»'],
    ],
  },
  {
    id: 'senuelo', title: 'El señuelo', from: 'nau', reward: 7000,
    intro: [
      ['vidal', 'Inspectora Vidal, delitos económicos. Sé lo del sobre. También sé quién paga a media comisaría del distrito.'],
      ['vidal', 'Hoy mueven los libros de cuentas. Necesito que esas patrullas miren hacia otro lado. Hacia usted.'],
      ['alex', '¿Me está pidiendo que me persiga la policía?'],
      ['vidal', 'Le estoy pidiendo que no le cojan.'],
    ],
    stages: [
      { text: 'Pasa por delante de la facultad de Blasco Ibáñez', to: 'blasco', heat: 2, say: [['movil', 'Radio: «Turismo sospechoso en Blasco Ibáñez. A todas las unidades».']] },
      { text: 'Aguanta y despista a las patrullas', lose: true },
      { text: 'Reúnete con Vidal en el carrer de la Pau', to: 'notaria', lose: true },
    ],
    outro: [
      ['vidal', 'Tenemos la mitad de los libros. Con la otra mitad, Ródenas cae.'],
      ['rita', 'Mientras tú corrías, he firmado con dos cadenas de supermercados. Hacen falta furgonetas. Muchas.'],
    ],
  },
  {
    id: 'libros', title: 'La otra mitad', from: 'notaria', reward: 24000,
    intro: [
      ['didac', 'El contable de Ródenas trae el coche a mi taller. Hoy se lo ha dejado abierto.'],
      ['vidal', 'Yo no he oído eso. Si aparecieran unos papeles en Serrans, los leería con interés.'],
    ],
    stages: [
      { text: 'Recoge los papeles en el taller', to: 'taller', pace: 5.6, heat: 2, say: [['didac', 'Toma y corre. Lo digo en serio: corre.']] },
      { text: 'Llévaselos a Vidal a Serrans, sin nadie detrás', to: 'serrans', lose: true },
    ],
    outro: [
      ['vidal', 'Sobornos, amenazas, veinte edificios. Mañana lo ve el juez.'],
      ['rodenas', 'Se equivoca de enemigo. Yo construí esta ciudad. Usted reparte cenas.'],
    ],
  },
  {
    id: 'ciudad', title: 'La ciudad es tuya', from: 'amparo', reward: 150000,
    intro: [
      ['rita', 'Subasta judicial. Ródenas vende la calle entera hoy. Si entregamos la oferta antes que su gente, Russafa es nuestra.'],
      ['amparo', 'Entró aquí con doce euros y una mochila. Miradle ahora.'],
      ['movil', 'Ródenas ha gastado su último favor: todas las patrullas tienen tu matrícula.'],
    ],
    stages: [
      { text: 'Recoge el aval en el carrer de Colón', to: 'colon', pace: 5.6, heat: 3, say: [['rita', 'Aval firmado. Tienes a media ciudad detrás. ¡Vete ya!']] },
      { text: 'Llega a Corts Valencianes sin nadie detrás', to: 'torre', lose: true },
    ],
    outro: [
      ['rodenas', '¿Cuánto quiere por olvidar todo esto?'],
      ['alex', 'Doce euros. Los tenía al llegar.'],
      ['amparo', 'La calle se queda como está. Y tú, a cenar, que estás en los huesos.'],
      ['rita', 'Turia Exprés vale más que el Grupo Ródenas. Por cierto: su torre está en venta. Míralo en el móvil.'],
    ],
  },
]
/** What people call you, by the value of everything you own. */
export const TITLES: [number, string][] = [
  [0, 'Sin nada'], [60, 'Repartidor'], [400, 'Conocido en el barrio'], [2500, 'Autónomo'], [12000, 'Empresario'], [60000, 'Magnate del reparto'], [150000, 'Dueño de la ciudad'],
]
