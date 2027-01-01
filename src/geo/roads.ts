import { Packer, Reader } from './city.ts'
import type { XY } from './projection.ts'
import type { Flyover } from './flyover.ts'
import type { Bore } from './underpass.ts'

/** One direction of a street between two junctions, as written by `scripts/import-roads.ts`. */
export type Link = {
  id: number; name: string
  /** Junctions at both ends. */
  from: number; to: number
  /** Lanes of the whole carriageway, shared with the other direction when `both`. */
  lanes: number; both: boolean
  /** Metres per second. */
  speed: number
  /** Importance of the street, from 1 for local ones to 4. */
  rank: number
  line: XY[]; next: number[]
  /** Road below the streets along which it runs. Without it, the stretch is level with them. */
  bore?: Bore
  bridge?: Flyover
}
type Raw = Omit<Link, 'id' | 'name' | 'bore' | 'bridge'> & { name: number }
/** Speeds in km/h. Coordinates share the packing of the rest of the city. */
export function packRoads(links: Raw[]) {
  const p = new Packer()
  for (const l of links) {
    p.count(l.name); p.count(l.from); p.count(l.to)
    p.count(l.lanes * 2 + Number(l.both)); p.count(l.speed); p.count(l.rank)
    p.count(l.next.length); l.next.forEach((n) => p.count(n))
    p.line(l.line)
  }
  return p.text
}
export function roadsFrom(source: string): Link[] {
  const d = JSON.parse(source), r = new Reader(d.links), links: Link[] = []
  while (r.more) {
    const name = d.names[r.count()], from = r.count(), to = r.count(), n = r.count(), speed = r.count() / 3.6, rank = r.count()
    const next = Array.from({ length: r.count() }, () => r.count())
    links.push({ id: links.length, name, from, to, lanes: n >> 1, both: n % 2 === 1, speed, rank, next, line: r.line() })
  }
  return links
}
/** Stop lines and conflicts that `Network.learn` reads. */
export const detailFrom = (source: string): string => JSON.parse(source).detail
