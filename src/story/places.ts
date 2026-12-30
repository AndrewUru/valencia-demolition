import type { XY } from '../geo/projection.ts'
import type { Network } from '../traffic/network.ts'
import { PLACES, type PlaceId } from './script.ts'
import type { City } from './career.ts'

/** The places of the story on the right-hand lane of their streets, and the ways between them. */
export function cityOf(net: Network): City {
  const found = new Map<PlaceId, XY>()
  const locate = (id: PlaceId): XY => {
    const { street, near: [x, z] } = PLACES[id]
    let best = Infinity, at: XY = [x, z]
    for (const l of net.links) {
      if (l.name !== street || !l.next.length || !net.of[l.id].length) continue
      const path = net.of[l.id].at(-1)!.path, q = path.near(x, z), s = Math.min(Math.max(q.s, Math.min(8, path.length / 2)), Math.max(path.length - 12, path.length / 2)), p = path.at(s), d = Math.hypot(p.x - x, p.z - z)
      if (d < best) { best = d; at = [p.x, p.z] }
    }
    return at
  }
  return {
    at: (id) => { let p = found.get(id); if (!p) found.set(id, (p = locate(id))); return p },
    way: (from, to) => net.route(net.nearest(...from, undefined, 260), net.nearest(...to, undefined, 260))?.length ?? Math.hypot(from[0] - to[0], from[1] - to[1]) * 1.4,
  }
}
