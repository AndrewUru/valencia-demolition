import type { Lane, Network } from './network.ts'
import { dist } from '../geo/projection.ts'

export type Light = 'green' | 'amber' | 'red'
/** Seconds of each colour. Between two greens there is a moment with everything in red. */
const AMBER = 3, CLEAR = 2, MAIN = 17, SIDE = 11
/** Metres around the busiest junction that share its lights, as carriageways of an avenue cross one by one. */
const REACH = 34
/** Way into a crossing, with the lanes of one street and the turn it takes in the cycle. */
export type Approach = { link: number; x: number; z: number; plan: Plan; second: boolean }
type Plan = { first: number; second: number; shift: number }

/**
 * Traffic lights where main streets cross. Their places are estimated from the map
 * of streets: they are not an inventory of the real ones. Every crossing has two
 * phases, one for the main street and another for whatever crosses it.
 */
export class Signals {
  readonly approaches: Approach[] = []
  clock = 0
  private at = new Map<number, Approach>()
  constructor(net: Network) {
    const { links } = net, into = new Map<number, number[]>(), touching = new Map<number, number[]>()
    const put = (m: Map<number, number[]>, k: number, v: number) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }
    for (const l of links) { put(into, l.to, l.id); put(touching, l.to, l.id); put(touching, l.from, l.id) }
    const place = (n: number) => { const l = links[touching.get(n)![0]]; return l.from === n ? l.line[0] : l.line.at(-1)! }
    const angle = (id: number) => { const p = net.middles[id], a = p.at(p.length); return Math.atan2(a.dz, a.dx) }
    const weight = (n: number) => into.get(n)!.reduce((w, id) => w + links[id].rank ** 2, 0)
    const taken = new Set<number>()
    for (const seed of [...into.keys()].filter((n) => into.get(n)!.some((id) => links[id].rank > 2)).sort((a, b) => weight(b) - weight(a) || a - b)) {
      if (taken.has(seed)) continue
      const middle = place(seed), group = new Set([seed])
      for (const n of group) for (const id of touching.get(n)!) for (const m of [links[id].from, links[id].to]) if (!taken.has(m) && dist(place(m), middle) < REACH) group.add(m)
      // Short stretches cannot hold a queue, so they keep the ordinary preference.
      const ways = [...group].flatMap((n) => into.get(n) ?? []).filter((id) => links[id].rank > 1 && !group.has(links[id].from) && net.middles[id].length > 22)
      if (ways.length < 2) continue
      const lead = ways.reduce((a, b) => (links[b].rank > links[a].rank ? b : a)), along = angle(lead)
      const across = ways.filter((id) => Math.abs(Math.sin(angle(id) - along)) > 0.64)
      if (!across.length || links[lead].rank < 3) continue
      for (const n of group) taken.add(n)
      const even = across.some((id) => links[id].rank >= links[lead].rank)
      const plan: Plan = { first: even ? (MAIN + SIDE) / 2 : MAIN, second: even ? (MAIN + SIDE) / 2 : SIDE, shift: (seed * 7.3) % 38 }
      for (const id of ways) {
        const p = net.middles[id], end = p.at(p.length), a = { link: id, x: end.x, z: end.z, plan, second: across.includes(id) }
        this.approaches.push(a)
        this.at.set(id, a)
      }
    }
  }
  step(dt: number) { this.clock += dt }
  /** Colour for those who leave a lane, or nothing where there are no lights. */
  light(lane: Lane): Light | undefined { const a = this.at.get(lane.link.id); return a && this.colour(a) }
  colour({ plan, second }: Approach): Light {
    const { first, shift } = plan, whole = first + plan.second + 2 * (AMBER + CLEAR), green = second ? plan.second : first
    const t = (this.clock + shift + (second ? whole - first - AMBER - CLEAR : 0)) % whole
    return t < green ? 'green' : t < green + AMBER ? 'amber' : 'red'
  }
}
