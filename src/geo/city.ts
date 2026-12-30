import type { XY } from './projection.ts'
import type { ComplexMap } from './complex.ts'

/**
 * València from the Ciutat de les Arts to the Nou Mestalla, in the frame of the
 * complex. Coordinates travel as zigzag varints in units of 20 cm, each point
 * relative to the previous one, so that the whole city fits in the single file.
 */
/** `dressed` blocks have a drawing of their own. `height` is the level of the roof; `base` is where the walls start, below zero in the riverbed. */
export type Block = { height: number; ring: XY[]; seed: number; base?: number; dressed?: boolean }
/** `on` tells which ends, first and last, go on as a road drawn elsewhere, such as a ramp. */
export type Street = { width: number; walk: boolean; line: XY[]; on?: [boolean, boolean] }
export type Ground = 'park' | 'grass' | 'pitch' | 'water'
export const GROUNDS: Ground[] = ['park', 'grass', 'pitch', 'water']
export type City = {
  source: string; license: string
  bounds: { x0: number; x1: number; z0: number; z1: number }
  blocks: Block[]; streets: Street[]; grounds: { kind: Ground; ring: XY[] }[]; trees: XY[]
}
const UNIT = 0.2

export class Packer {
  private bytes: number[] = []
  private x = 0
  private z = 0
  count(n: number) {
    while (n > 127) { this.bytes.push((n & 127) | 128); n = Math.floor(n / 128) }
    this.bytes.push(n)
  }
  point([x, z]: XY) {
    const u = Math.round(x / UNIT), v = Math.round(z / UNIT)
    for (const d of [u - this.x, v - this.z]) this.count(d < 0 ? -d * 2 - 1 : d * 2)
    this.x = u; this.z = v
  }
  line(points: XY[]) {
    this.count(points.length)
    for (const p of points) this.point(p)
  }
  get text() {
    let s = ''
    for (const b of this.bytes) s += String.fromCharCode(b)
    return btoa(s)
  }
}
export class Reader {
  private bytes: string
  private i = 0
  private x = 0
  private z = 0
  constructor(text: string) { this.bytes = atob(text) }
  get more() { return this.i < this.bytes.length }
  count() {
    let n = 0, k = 1, b
    do { b = this.bytes.charCodeAt(this.i++); n += (b & 127) * k; k *= 128 } while (b > 127)
    return n
  }
  private step() { const n = this.count(); return n % 2 ? -(n + 1) / 2 : n / 2 }
  point(): XY {
    this.x += this.step(); this.z += this.step()
    return [this.x * UNIT, this.z * UNIT]
  }
  line() { return Array.from({ length: this.count() }, () => this.point()) }
}
function all<V>(text: string, read: (r: Reader) => V) {
  const r = new Reader(text), out: V[] = []
  while (r.more) out.push(read(r))
  return out
}
export function cityFrom(source: string): City {
  const d = JSON.parse(source)
  let seed = 0
  return {
    source: d.source, license: d.license, bounds: d.bounds,
    // Rings are stored open; blocks keep them so, with the interior always on the same side.
    blocks: all(d.blocks, (r) => ({ height: r.count() / 2, ring: r.line(), seed: seed++ })),
    streets: all(d.streets, (r) => { const n = r.count(); return { width: (n >> 1) / 10, walk: n % 2 === 1, line: r.line() } }),
    grounds: all(d.grounds, (r) => ({ kind: GROUNDS[r.count()], ring: r.line() })),
    trees: all(d.trees, (r) => r.point()),
  }
}
/** Mapped buildings beside the complex, which have their own drawing. */
export const solids = (map: ComplexMap): Block[] =>
  map.shapes.filter((s) => s.kind === 'building').map(({ ring, height = 20, osm }) => {
    const open = ring.slice(0, -1), area = open.reduce((n, [x, z], i) => { const [u, v] = open[(i + 1) % open.length]; return n + x * v - u * z }, 0)
    return { height, ring: area < 0 ? open.reverse() : open, seed: osm }
  })
