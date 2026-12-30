import type { XY } from '../geo/projection.ts'
import type { Underpasses } from '../geo/underpass.ts'
import type { Network } from '../traffic/network.ts'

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

/** Face along the first lane of the chosen carriageway, at the foot of the ramp. */
export function giorgetaStart(net: Network, toward: string | null) {
  const way = toward === 'peris' ? net.bridge?.ways[0] : toward === 'giorgeta' ? net.bridge?.ways[1] : undefined
  if (way) return net.of[way[0].id].at(-1)?.path.at(1)
}

/** Start on the right lane on level ground, a short approach before the descent.
 * The streets above and the opposite carriageway can be closer in plan. */
export function gransViesStart(passes: Underpasses, net: Network, toward: string | null) {
  const index = toward === 'germanies' ? 0 : toward === 'ramon-y-cajal' ? 1 : -1
  if (index < 0) return
  const link = passes.map.passes.find((p) => p.id === 'grans-vies')?.bores[index]?.link
  if (link === undefined) return
  const lane = net.of[link]?.at(-1), bore = lane?.link.bore
  if (!lane || !bore) return
  const s = lane.path.near(...bore.place(bore.dug[0])).s
  return lane.path.at(Math.max(0, s - 36))
}
