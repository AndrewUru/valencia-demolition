import type { XY } from '../geo/projection.ts'

/** Destinations that are not landmarks, on the streets open to traffic. */
export type Spot = { id: string; name: string; at: XY }
export const SPOTS: Spot[] = [
  { id: 'cauce', name: 'Cauce del Túria · Serrans', at: [-3176, -652] },
  { id: 'sorolla', name: 'Estació Joaquín Sorolla · AVE', at: [-1935, 1290] },
  { id: 'arts', name: 'Ciutat de les Arts i les Ciències', at: [50, 201] },
]
/** Where the car starts: plaça de Santa Mònica, across the river from the towers. */
export const CAR_START: XY = [-3156, -887]
/** Cars around the player unless the address asks for another number. */
export const CARS = 24
