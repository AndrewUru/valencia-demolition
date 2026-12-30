import { clamp } from '../config.ts'
import { Path } from '../traffic/network.ts'
import type { City, Street } from './city.ts'
import { Profile, type Knot } from './profile.ts'
import { dist, mix, type XY } from './projection.ts'
import type { Link } from './roads.ts'
import { RAIL, SLAB } from './river.ts'

/** One carriageway below the streets, as written by `scripts/import-underpass.ts`. */
export type BoreMap = {
  /** Link at survey time and the ways of OpenStreetMap it is made of. */
  link: number; ways: number[]
  /** Per direction, in km/h as in the road import. */
  street: string; speed: number
  lanes: number; half: number
  /** Height limit on its signs, in metres, only if it is mapped. */
  limit?: number
  line: XY[]; knots: Knot[]
  /** Metres along it between which it has a roof. */
  covered: [number, number]
  /** Level of the open ramps in the terrain model of the IGN, to compare with. */
  survey: Knot[]
}
export type UnderpassMap = {
  source: string; license: string; terrain: string; retrieved: string
  passes: { id: string; name: string; bores: BoreMap[] }[]
}
type Spot = { s: number; w: number; dx: number; dz: number }
/** Below this level a machine is in the trench, and not on the street beside it. */
const DOWN = -0.15
/** The walls start where the road is this deep, and are this thick. */
export const LIP = 0.3, WALL = 0.3

export class Bore {
  readonly map: BoreMap
  readonly name: string
  readonly axis: Path
  readonly profile: Profile
  readonly half: number
  /** Metres along it: where it leaves the level of the streets and where it is back. */
  readonly dug: [number, number]
  /** The same for the stretch with walls. */
  readonly walled: [number, number]
  private box: { x0: number; x1: number; z0: number; z1: number }
  constructor(map: BoreMap, name: string) {
    this.map = map
    this.name = name
    this.axis = new Path(map.line)
    this.profile = new Profile(map.knots)
    this.half = map.half
    const range = (deep: number): [number, number] => {
      let a = 0, b = this.axis.length
      while (a < b && this.profile.y(a) > -deep) a += 0.25
      while (b > a && this.profile.y(b) > -deep) b -= 0.25
      return [a, b]
    }
    this.dug = range(0.03)
    this.walled = range(LIP)
    const xs = map.line.map((p) => p[0]), zs = map.line.map((p) => p[1])
    this.box = { x0: Math.min(...xs) - 12, x1: Math.max(...xs) + 12, z0: Math.min(...zs) - 12, z1: Math.max(...zs) + 12 }
  }
  roofed(s: number) { return s > this.map.covered[0] && s < this.map.covered[1] }
  /** Place along the road and metres to its right, if the point is within `reach` of its middle. */
  locate(x: number, z: number, reach = this.half): Spot | undefined {
    const { x0, x1, z0, z1 } = this.box
    if (x < x0 || x > x1 || z < z0 || z > z1) return
    const { s, d } = this.axis.near(x, z)
    if (d > reach) return
    const p = this.axis.at(s), side = (z - p.z) * p.dx - (x - p.x) * p.dz
    // Before the first point and after the last one there is no road.
    if (d > Math.abs(side) + 0.5 && (s < 0.01 || s > this.axis.length - 0.01)) return
    return { s, w: Math.sign(side) * d, dx: p.dx, dz: p.dz }
  }
  /** Level of the road beside a point. */
  level(x: number, z: number) { return this.profile.y(this.axis.near(x, z).s) }
  place(s: number, w = 0): XY { const p = this.axis.at(s); return [p.x - p.dz * w, p.z + p.dx * w] }
  /** Outline of the holes in the ground: one for each open ramp. */
  get holes(): XY[][] {
    const [a, b] = this.dug, [c, d] = this.map.covered
    return [[a, c], [d, b]].filter(([p, q]) => q - p > 1).map(([p, q]) => {
      const n = Math.ceil((q - p) / 4), side = (w: number) => Array.from({ length: n + 1 }, (_, i) => this.place(p + ((q - p) * i) / n, w))
      // Positive area, like every other outline.
      return [...side(-this.half - 0.05), ...side(this.half + 0.05).reverse()]
    })
  }
}

/**
 * Roads that pass below the streets. It answers the same questions as the riverbed:
 * what there is to stand on, what stands in the way and where a line of sight ends.
 * Wherever it has nothing to say it returns nothing, and the rest of the ground counts.
 */
export class Underpasses {
  readonly map: UnderpassMap
  readonly bores: Bore[]
  constructor(map: UnderpassMap) {
    this.map = map
    this.bores = map.passes.flatMap((p) => p.bores.map((b) => new Bore(b, p.name)))
  }
  /** Tell each stretch of the network which road it runs along. */
  bind(links: Link[]) {
    for (const [i, b] of this.bores.entries()) {
      // Reimporting surface streets may shift the entire suffix. Never attach a
      // height profile to a different street which now happens to have its ID.
      const matches = (l?: Link) => l && l.line.length === b.map.line.length &&
        l.line.every((p, j) => dist(p, b.map.line[j]) < 0.16) // roads rounded to a 20 cm grid
      const id = matches(links[b.map.link]) ? b.map.link : links.length - this.bores.length + i
      if (!matches(links[id])) throw Error('Pasos inferiores sin su red: ejecuta npm run import:underpass')
      b.map.link = id
      links[id].bore = b
    }
    return links
  }
  private at(x: number, z: number, reach?: number): { bore: Bore; spot: Spot } | undefined {
    let best: { bore: Bore; spot: Spot } | undefined
    for (const bore of this.bores) {
      const spot = bore.locate(x, z, reach)
      if (spot && spot.s > bore.dug[0] && spot.s < bore.dug[1] && (!best || Math.abs(spot.w) < Math.abs(best.spot.w))) best = { bore, spot }
    }
    return best
  }
  /** The road a machine at this height is on, if it is below the streets. */
  under(x: number, z: number, y: number): Bore | undefined {
    if (y >= DOWN) return
    const found = this.at(x, z, 4.2)
    return found && y < found.bore.profile.y(found.spot.s) + 6 ? found.bore : undefined
  }
  /** Level of the road under a point, unless it has a roof and one asks from above it. */
  height(x: number, z: number, from = Infinity): number | undefined {
    const found = this.at(x, z)
    if (!found || (from >= -SLAB && found.bore.roofed(found.spot.s))) return
    return found.bore.profile.y(found.spot.s)
  }
  /** Underside of the roof over a point below it. */
  roof(x: number, z: number, y: number) {
    if (y >= -SLAB) return
    const found = this.at(x, z)
    return found?.bore.roofed(found.spot.s) ? -SLAB : undefined
  }
  /** Nearest free place for a circle whose underside is at `y`. */
  push(x: number, z: number, radius: number, y: number): XY | undefined {
    if (y >= RAIL) return
    if (y < DOWN) {
      const found = this.at(x, z, 4.2)
      if (!found) return
      const { bore, spot } = found, room = Math.max(0.2, bore.half - radius)
      return Math.abs(spot.w) <= room || spot.s < bore.walled[0] || spot.s > bore.walled[1] ? undefined : bore.place(spot.s, clamp(spot.w, -room, room))
    }
    // From the street: out of the open trench, by the shortest way that does not end in the one next to it.
    const r = Math.min(radius, 2.6)
    for (const bore of this.bores) {
      const reach = bore.half + WALL + r, spot = bore.locate(x, z, reach)
      if (!spot || spot.s < bore.walled[0] || spot.s > bore.walled[1]) continue
      const [c, d] = bore.map.covered, { s, w } = spot
      if (s >= c + r && s <= d - r) continue
      const ends = [c + r + 0.01, d - r - 0.01].map((e) => ({ by: Math.abs(e - s), at: bore.place(e, w) }))
      const ways = [...[1, -1].map((e) => ({ by: reach - w * e, at: bore.place(s, e * (reach + 0.01)) })), ends[s < (c + d) / 2 ? 0 : 1]].sort((p, q) => p.by - q.by)
      return ways.find(({ at }) => !this.bores.some((o) => o !== bore && this.gap(o, at, r)))?.at ?? ways[0].at
    }
  }
  private gap(bore: Bore, [x, z]: XY, r: number) {
    const spot = bore.locate(x, z, bore.half + WALL + r - 0.02)
    return !!spot && spot.s > bore.walled[0] && spot.s < bore.walled[1] && !(spot.s > bore.map.covered[0] + r && spot.s < bore.map.covered[1] - r)
  }
  /** Distance along a line to a wall, the road or the roof. Infinity when it leaves by the open top; nothing when it never goes below. */
  ray(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): number | undefined {
    const air = (t: number) => {
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t, found = this.at(x, z)
      if (!found) return false
      return y > found.bore.profile.y(found.spot.s) && (y < -SLAB || !found.bore.roofed(found.spot.s))
    }
    let t = 0
    if (from.y >= 0) {
      if (dir.y >= 0) return
      t = -from.y / dir.y + 1e-3
      if (t >= max || !air(t)) return
    } else if (!air(0)) return
    while (t < max) {
      const next = Math.min(max, t + 0.5)
      if (from.y + dir.y * next >= 0 && air(t + (-(from.y + dir.y * t) / dir.y) * 0.98)) return Infinity
      if (air(next)) { t = next; continue }
      let lo = t, hi = next
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (air(m)) lo = m; else hi = m }
      return hi
    }
    return Infinity
  }
}
export const underpassesFrom = (source: string) => new Underpasses(JSON.parse(source))

/** Width with which a street of the city is drawn. */
const drawn = (lanes: number) => lanes * 3.3 + 1
/**
 * The city as it is drawn: the streets that are really these roads stop where they go
 * down, and no tree grows in the trench. The data of the map are left as they were.
 */
export function carve(city: City, passes: Underpasses): City {
  const own = (street: Street) => street.walk ? undefined : passes.bores.find((b) => {
    let on = 0
    const { line } = street, n = 24
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) / n) * (line.length - 1), k = Math.floor(at), p = mix(line[k], line[k + 1], at - k), spot = b.locate(...p, 1)
      const dx = line[k + 1][0] - line[k][0], dz = line[k + 1][1] - line[k][1]
      if (spot && Math.abs(dx * spot.dx + dz * spot.dz) > 0.9 * Math.hypot(dx, dz)) on++
    }
    return on > n * 0.6
  })
  return {
    ...city,
    streets: city.streets.flatMap((street) => {
      const b = own(street)
      if (!b) return [street]
      const s = street.line.map((p) => b.axis.near(...p).s), lo = Math.min(...s), hi = Math.max(...s)
      return [[lo, Math.min(hi, b.dug[0])], [Math.max(lo, b.dug[1]), hi]].filter(([p, q]) => q - p > 1)
        .map(([p, q]) => ({ ...street, width: Math.min(street.width, drawn(b.map.lanes)), line: b.axis.cut(p, q), on: [p === b.dug[1], q === b.dug[0]] as [boolean, boolean] }))
    }),
    trees: city.trees.filter((p) => !passes.bores.some((b) => { const spot = b.locate(...p, b.half + 1.6); return spot && spot.s > b.dug[0] && spot.s < b.dug[1] && !b.roofed(spot.s) })),
  }
}
