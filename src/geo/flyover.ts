import { clamp, type Point } from '../config.ts'
import { Path } from '../traffic/network.ts'
import type { Block, City } from './city.ts'
import { Profile } from './profile.ts'
import type { XY } from './projection.ts'
import type { Link } from './roads.ts'

/** One shared cross-section for both carriageways, the mesh and the collision surfaces. */
export class Flyover {
  readonly axis: Path
  readonly profile: Profile
  readonly ways: [Link[], Link[]]
  readonly piers = [154, 188, 216, 259, 280, 318, 350, 397, 433, 469, 499]
  readonly columns: Block[]
  readonly span: XY
  readonly start: number
  readonly end: number
  readonly railStart: number
  readonly slab = 1.05
  private bounds: number[]
  private sections: { x: number; z: number; dx: number; dz: number; s: number; length: number }[]
  constructor(ways: [Link[], Link[]], axis: Path) {
    this.ways = ways
    this.axis = axis
    const a = this.start = (axis.length - 620) / 2, b = this.end = axis.length - a
    this.profile = new Profile([[0, 0], [a, 0], [a + 175, 8.4], [b - 175, 8.4], [b, 0], [axis.length, 0]], 8)
    // Start the west parapet after the slip road has cleared the carriageway.
    this.railStart = a + 4
    this.span = [136, 510]
    let run = 0
    this.sections = axis.points.slice(1).map(([x, z], i) => {
      const [u, v] = axis.points[i], length = Math.hypot(x - u, z - v)
      const section = { x: u, z: v, dx: (x - u) / length, dz: (z - v) / length, s: run, length }
      run += length
      return section
    })
    const xs = axis.points.map(p => p[0]), zs = axis.points.map(p => p[1])
    this.bounds = [Math.min(...xs) - 20, Math.max(...xs) + 20, Math.min(...zs) - 20, Math.max(...zs) + 20]
    this.columns = this.piers.map((s, seed) => {
      const { x, z } = axis.at(s)
      const ring = Array.from({ length: 12 }, (_, i): XY => [x + 1.2 * Math.cos(i * Math.PI / 6), z + 1.2 * Math.sin(i * Math.PI / 6)])
      return { ring, seed, height: this.profile.y(s) - this.slab }
    })
    for (const l of ways.flat()) l.bridge = this
  }
  /** Widen only at the approaches, where the imported lanes fan out. */
  half(s: number) { return 9 + 2.05 * clamp((170 - s) / 75, 0, 1) + 0.25 * clamp((s - 420) / 180, 0, 1) }
  open(s: number) { return s >= this.span[0] && s <= this.span[1] }
  place(s: number, w = 0): XY {
    const { x, z } = this.axis.at(s), a = this.axis.at(s - 3), b = this.axis.at(s + 3)
    const k = w / Math.hypot(b.x - a.x, b.z - a.z)
    return [x - k * (b.z - a.z), z + k * (b.x - a.x)]
  }
  locate(x: number, z: number, margin = 0) {
    const [x0, x1, z0, z1] = this.bounds
    if (x < x0 || x > x1 || z < z0 || z > z1) return
    // Wheel contacts and camera rays sample this repeatedly. Reject distant sections
    // before projecting and compare squared distances without allocating points.
    let best = Infinity, s = 0, w = 0, dx = 0, dz = 0
    for (const p of this.sections) {
      const u = x - p.x, v = z - p.z
      if (Math.abs(u) > p.length + 12 + margin || Math.abs(v) > p.length + 12 + margin) continue
      const t = clamp(u * p.dx + v * p.dz, 0, p.length)
      const d = (u - t * p.dx) ** 2 + (v - t * p.dz) ** 2
      if (d >= best) continue
      best = d; s = p.s + t; dx = p.dx; dz = p.dz; w = v * dx - u * dz
    }
    const half = this.half(s)
    if (best > (half + margin) ** 2 || s <= 0 || s >= this.axis.length) return
    return { s, w, half, dx, dz, y: this.profile.y(s) }
  }
  level(x: number, z: number) { return this.locate(x, z)?.y ?? 0 }
  height(x: number, z: number, from: number) {
    const p = this.locate(x, z)
    if (p && p.y <= from) return p.y
  }
  roof(x: number, z: number, y: number) {
    const p = this.locate(x, z)
    if (p && this.open(p.s) && y < p.y - this.slab) return p.y - this.slab
  }
  push(x: number, z: number, radius: number, y: number): XY | undefined {
    const p = this.locate(x, z, radius + 0.4)
    if (!p || p.s < this.railStart || p.s > this.end || y > p.y + 1) return
    const side = Math.sign(p.w) || 1, d = Math.abs(p.w)
    if (y < p.y - 1 && this.open(p.s)) return
    const outside = y < p.y - 1 || d > p.half && y < 0.3
    const free = outside ? Math.max(d, p.half + radius) : clamp(d, radius + 0.22, p.half - radius - 0.32)
    if (Math.abs(free - d) < 1e-5) return
    const shift = side * (free - d)
    return [x - p.dz * shift, z + p.dx * shift]
  }
  /** Intersect the actual sloping slab, its retaining walls and the raised barriers. */
  ray(from: Point, dir: Point, max: number) {
    const [x0, x1, z0, z1] = this.bounds
    let low = 0, high = max
    for (const [a, v, lo, hi] of [[from.x, dir.x, x0, x1], [from.y, dir.y, 0, 10], [from.z, dir.z, z0, z1]]) {
      if (!v) { if (a < lo || a > hi) return; continue }
      const u = (lo - a) / v, w = (hi - a) / v
      low = Math.max(low, Math.min(u, w)); high = Math.min(high, Math.max(u, w))
      if (low > high) return
    }
    const solid = (t: number) => {
      const p = this.locate(from.x + t * dir.x, from.z + t * dir.z)
      if (!p || p.s < this.start || p.s > this.end) return false
      const h = from.y + t * dir.y - p.y, w = Math.abs(p.w)
      return h <= (p.s >= this.railStart && (w > p.half - 0.32 || w < 0.22) ? 0.85 : 0) && (!this.open(p.s) || h >= -this.slab)
    }
    for (let t = low; t <= high; t += 0.25) {
      if (!solid(t)) continue
      let a = Math.max(low, t - 0.25), b = t
      for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (solid(m)) b = m; else a = m }
      return b
    }
  }
  /** Omit just the flat copies of the elevated streets. Keep cross streets and service roads. */
  lift(city: City): City {
    // A single street in the scenery can be split into several directed links.
    const ends = new Set(this.ways.flat().flatMap(l => [l.line[0].join(), l.line.at(-1)!.join()]))
    return { ...city, streets: city.streets.filter(l => l.walk || l.width < 7 ||
      !ends.has(l.line[0].join()) || !ends.has(l.line.at(-1)!.join()) ||
      !l.line.every(([x, z]) => this.axis.near(x, z).d < 7)) }
  }
}

/** Resolve by map coordinates and legal continuations. Re-importing may renumber links. */
export function giorgeta(links: Link[]) {
  function way(start: XY, finish: XY) {
    const near = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1
    let l: Link | undefined = links.find(l => !l.both && l.lanes === 2 && near(l.line[0], start))
    const result: Link[] = []
    while (l && !l.both && !result.includes(l)) {
      result.push(l)
      if (near(l.line.at(-1)!, finish)) return result
      l = l.next.length === 1 ? links[l.next[0]] : undefined
    }
  }
  const east = way([-1936.4, 1607.8], [-1480.6, 1342.4]), west = way([-1490.2, 1338.8], [-1932.8, 1596])
  if (!east || !west) return
  const path = (way: Link[]) => new Path(way.flatMap((l, i) => l.line.slice(i ? 1 : 0)))
  const a = path(east), b = path(west), n = Math.ceil(a.length / 5)
  const axis = new Path(Array.from({ length: n + 1 }, (_, i): XY => {
    const p = a.at(a.length * i / n), q = b.at(b.near(p.x, p.z).s)
    return [(p.x + q.x) / 2, (p.z + q.z) / 2]
  }))
  if (axis.length > 620 && axis.length < 665) return new Flyover([east, west], axis)
}
