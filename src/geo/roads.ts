import type { XY } from './projection.ts'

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
}
export function roadsFrom(source: string): Link[] {
  const d = JSON.parse(source)
  return d.links.map((l: Record<string, never> & { line: number[]; name: number; both: number; speed: number }, id: number) => ({
    ...l, id, name: d.names[l.name], both: !!l.both, speed: l.speed / 3.6,
    line: Array.from({ length: l.line.length / 2 }, (_, i): XY => [l.line[i * 2], l.line[i * 2 + 1]]),
  }))
}
