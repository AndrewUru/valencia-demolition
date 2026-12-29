import { clamp } from '../config.ts'
import type { Block, City } from './city.ts'
import { contains, dist, mix, type XY } from './projection.ts'

/** Kinds of bridge that are drawn differently. */
export type Style = 'stone' | 'girder' | 'comb' | 'flowers'
export type Bridge = { osm: number; name: string; style: Style; arches?: number; rings: XY[][] }
/** Landing beside the wall, level with the street, and slope along the wall. `in` points to the middle of the bed. */
export type Ramp = { at: XY; along: XY; in: XY }
export type RiverMap = {
  source: string; license: string; terrain: string
  depth: number; outline: XY[]; slopes: { low: XY; high: XY }[]
  landing: number; run: number; wide: number
  bridges: Bridge[]; ramps: Ramp[]
}
/** Side of a wall that a machine cannot cross while its underside is between two heights. */
export type Barrier = { a: XY; b: XY; n: XY; lo: number; hi: number }
/** Wall of the bank, or edge of a deck, landing or slope. `y` is the ground at its foot at both ends. */
export type Edge = { a: XY; b: XY; n: XY; foot: [number, number]; top: [number, number]; open: boolean; bridge?: Bridge }

export const RAIL = 0.95
/** Thickness of the decks, and height above the street at which nothing stands in the way of a machine. */
export const SLAB = 0.9
const CELL = 24, STREET = -0.15
const key = (x: number, z: number) => (Math.floor(x / CELL) + 5000) * 10000 + Math.floor(z / CELL) + 5000
const shut = (r: XY[]): XY[] => [...r, r[0]]

/**
 * The old riverbed: a trench below the streets, the decks that cross it level with
 * them and the slopes that lead down. Everything else in the city stays at zero.
 */
export class River {
  readonly map: RiverMap
  readonly depth: number
  readonly banks: Edge[] = []
  readonly rails: Edge[] = []
  readonly barriers: Barrier[] = []
  private decks: { ring: XY[]; x0: number; x1: number; z0: number; z1: number }[]
  /** Squares crossed by the outline need the exact test; the others are all bed or all street. */
  private mixed = new Set<number>()
  private wet = new Map<number, boolean>()
  /** Sides of the outline by strips of eight metres. */
  private rows = new Map<number, [XY, XY][]>()
  private near = new Map<number, Barrier[]>()
  private box: { x0: number; x1: number; z0: number; z1: number }
  constructor(map: RiverMap) {
    this.map = map
    this.depth = map.depth
    const closed = shut(map.outline)
    const box = (r: XY[]) => { const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) } }
    this.box = box(map.outline)
    this.decks = map.bridges.flatMap((b) => b.rings).map((r) => ({ ring: shut(r), ...box(r) }))
    for (let i = 1; i < closed.length; i++) {
      const a = closed[i - 1], b = closed[i], n = Math.ceil(dist(a, b) / 2)
      for (let k = 0; k <= n; k++) { const [x, z] = mix(a, b, k / n); for (const e of [-1, 1]) for (const o of [-1, 1]) this.mixed.add(key(x + e, z + o)) }
      for (let k = Math.floor(Math.min(a[1], b[1]) / 8); k <= Math.floor(Math.max(a[1], b[1]) / 8); k++) {
        const row = this.rows.get(k)
        if (row) row.push([a, b]); else this.rows.set(k, [[a, b]])
      }
    }
    this.edges()
  }
  /** Within the walls of the river, whatever crosses above. */
  inside(x: number, z: number) {
    const { x0, x1, z0, z1 } = this.box
    if (x < x0 || x > x1 || z < z0 || z > z1) return false
    const k = key(x, z)
    if (this.mixed.has(k)) return this.within(x, z)
    let wet = this.wet.get(k)
    if (wet === undefined) this.wet.set(k, (wet = this.within(x, z)))
    return wet
  }
  private within(x: number, z: number) {
    let odd = false
    for (const [a, b] of this.rows.get(Math.floor(z / 8)) ?? []) if (a[1] > z !== b[1] > z && x < a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd
    return odd
  }
  onDeck(x: number, z: number) { return this.decks.some((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && contains(d.ring, [x, z])) }
  /** Level of the bed itself, without the ways down. */
  bed(x: number, z: number) {
    let y = -this.depth
    for (const { low, high } of this.map.slopes) {
      const t = ((x - low[0]) * (high[0] - low[0]) + (z - low[1]) * (high[1] - low[1])) / dist(low, high) ** 2
      y = Math.max(y, -this.depth * clamp(1 - t, 0, 1))
    }
    return y
  }
  /** Level of a way down, if the point is on one. */
  ramp(x: number, z: number) {
    const { landing, run, wide, ramps } = this.map
    for (const r of ramps) {
      const dx = x - r.at[0], dz = z - r.at[1]
      if (Math.abs(dx) + Math.abs(dz) > (landing + run) * 1.5) continue
      const s = dx * r.along[0] + dz * r.along[1], w = dx * r.in[0] + dz * r.in[1]
      // The wall is not quite straight: reach a little beyond it.
      if (s < 0 || s > landing + run || w < -1 || w > wide) continue
      return -this.depth * clamp((s - landing) / run, 0, 1)
    }
  }
  /** Solid ground: street, bed or way down. */
  ground(x: number, z: number) { return this.inside(x, z) ? this.ramp(x, z) ?? this.bed(x, z) : 0 }
  /** What a machine at some height would stand on, decks included. */
  height(x: number, z: number, from = Infinity) {
    const y = this.ground(x, z)
    return y < 0 && from >= 0 && this.onDeck(x, z) ? 0 : y
  }

  private edges() {
    const { outline, ramps, landing, run, wide, bridges } = this.map
    const mouth = ([x, z]: XY) => ramps.some((r) => {
      const dx = x - r.at[0], dz = z - r.at[1], s = dx * r.along[0] + dz * r.along[1]
      return s > 0.3 && s < landing + 2 && Math.abs(dx * r.in[0] + dz * r.in[1]) < 1.5
    })
    /** Pieces of about a metre and a half, joined again while they are alike. */
    const pieces = (a: XY, b: XY, n: XY, test: (p: XY) => 'none' | 'open' | 'shut', out: Edge[], bridge?: Bridge) => {
      const count = Math.max(1, Math.round(dist(a, b) / 1.5))
      let from = 0, last = test(mix(a, b, 0.5 / count))
      for (let i = 1; i <= count; i++) {
        const now = i < count ? test(mix(a, b, (i + 0.5) / count)) : undefined
        if (now === last) continue
        if (last !== 'none') {
          const p = mix(a, b, from / count), q = mix(a, b, i / count)
          out.push({ a: p, b: q, n, foot: [this.bed(...p), this.bed(...q)], top: [0, 0], open: last === 'open', bridge })
        }
        from = i
        if (now) last = now
      }
    }
    const normal = (a: XY, b: XY): XY => { const l = dist(a, b) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l] }
    // The outline has positive area: its normals point to the street.
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], n = normal(a, b)
      // Where the bed comes up to the street there is nothing to fall from.
      pieces(a, b, n, (p) => this.bed(...p) > -1.2 ? 'none' : this.onDeck(p[0] - n[0] * 0.3, p[1] - n[1] * 0.3) || mouth(p) ? 'open' : 'shut', this.banks)
    })
    for (const b of bridges) b.rings.forEach((ring) => ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], n = normal(p, q), inward: XY = [-n[0], -n[1]]
      pieces(p, q, inward, (m) => {
        const out: XY = [m[0] + n[0] * 0.3, m[1] + n[1] * 0.3]
        return !this.inside(...m) || !this.inside(...out) || this.onDeck(...out) ? 'none' : 'shut'
      }, this.rails, b)
    }))
    for (const e of this.banks) {
      if (!e.open) this.barriers.push({ a: e.a, b: e.b, n: e.n, lo: STREET, hi: RAIL - 0.05 })
      this.barriers.push({ a: e.b, b: e.a, n: [-e.n[0], -e.n[1]], lo: -Infinity, hi: STREET })
    }
    for (const e of this.rails) this.barriers.push({ a: e.a, b: e.b, n: e.n, lo: STREET, hi: RAIL - 0.05 })
    for (const r of ramps) {
      const at = (s: number, w: number): XY => [r.at[0] + r.along[0] * s + r.in[0] * w, r.at[1] + r.along[1] * s + r.in[1] * w]
      const side: XY = [-r.in[0], -r.in[1]]
      const wall = (a: XY, b: XY, n: XY, y: number) => {
        if (y < 0.8 - this.depth) return
        this.barriers.push({ a, b, n, lo: y - 0.6, hi: RAIL - 0.05 }, { a: b, b: a, n: [-n[0], -n[1]], lo: -Infinity, hi: y - 0.6 })
      }
      wall(at(0, 0), at(0, wide), r.along, 0)
      wall(at(0, wide), at(landing, wide), side, 0)
      for (let s = 0; s < run; s += 3) wall(at(landing + s, wide), at(landing + Math.min(run, s + 3), wide), side, (-this.depth * Math.min(run, s + 1.5)) / run)
    }
    for (const b of this.barriers) {
      const keys = new Set<number>(), n = Math.ceil(dist(b.a, b.b) / 6) || 1
      for (let i = 0; i <= n; i++) { const [x, z] = mix(b.a, b.b, i / n); for (const e of [-7, 7]) for (const o of [-7, 7]) keys.add(key(x + e, z + o)) }
      for (const k of keys) { const l = this.near.get(k); if (l) l.push(b); else this.near.set(k, [b]) }
    }
  }
  /** Nearest place for a circle at a height so that it does not go through a parapet or a wall. */
  push(x: number, z: number, radius: number, y: number): XY | undefined {
    const list = this.near.get(key(x, z))
    if (!list) return
    // Wide chassis overhang the parapets: only their middle has to stay on the bridge.
    const r = Math.min(radius, 2.6)
    let moved = false
    for (const { a, b, n, lo, hi } of list) {
      if (y < lo || y >= hi) continue
      const dx = b[0] - a[0], dz = b[1] - a[1], u = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), t = clamp(u, 0, 1)
      const px = a[0] + dx * t, pz = a[1] + dz * t, s = (x - px) * n[0] + (z - pz) * n[1]
      if (s >= r || s < -4) continue
      if (s < 0) {
        // Behind the wall only counts as having gone through it, not as standing on the next bridge.
        if (u < 0 || u > 1 || this.fits(x, z, y)) continue
        x = px + n[0] * (r + 0.01); z = pz + n[1] * (r + 0.01)
      } else {
        const d = Math.hypot(x - px, z - pz)
        if (d >= r) continue
        const nx = d > 1e-6 ? (x - px) / d : n[0], nz = d > 1e-6 ? (z - pz) / d : n[1]
        x = px + nx * (r + 0.01); z = pz + nz * (r + 0.01)
      }
      moved = true
    }
    return moved ? [x, z] : undefined
  }
  /** Whether there is ground at about that height. */
  private fits(x: number, z: number, y: number) {
    if (!this.inside(x, z)) return y >= STREET
    return Math.abs(this.height(x, z, y + 0.6) - y) < 0.8
  }
  /** Distance along a line to the ground, the walls or a deck. */
  ray(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max: number): number | undefined {
    const solid = (t: number) => {
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t
      if (y > 0) return false
      const g = this.ground(x, z)
      return y <= g || (y > -SLAB && this.onDeck(x, z))
    }
    let t = 0
    if (from.y > 0) {
      if (dir.y >= 0) return
      t = -from.y / dir.y
      if (t >= max) return
      if (solid(t + 1e-4)) return t
    } else if (solid(0)) return 0
    // Below the streets: small steps, then halve the last one.
    for (let step = 0.8; t < max; ) {
      const next = Math.min(max, t + step)
      if (from.y + dir.y * next > 0) return
      if (!solid(next)) { t = next; continue }
      let lo = t, hi = next
      for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (solid(m)) hi = m; else lo = m }
      return hi
    }
  }
}
export const riverFrom = (source: string) => new River(JSON.parse(source))

/** Straight stretch of a bridge between the walls: middle line, half width and where its piers stand. */
export type Span = { bridge: Bridge; from: XY; to: XY; half: number; piers: number[]; thick: number }
export function spans(river: River): Span[] {
  return river.map.bridges.flatMap((bridge) => {
    // Its direction is the axis along which the whole outline spreads most.
    const ring = bridge.rings[0], sides = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return { p, q, l: dist(p, q), c: mix(p, q, 0.5) } })
    const round = sides.reduce((n, e) => n + e.l, 0), m: XY = [sides.reduce((n, e) => n + e.c[0] * e.l, 0) / round, sides.reduce((n, e) => n + e.c[1] * e.l, 0) / round]
    let xx = 0, zz = 0, xz = 0, area = 0
    for (const { p, q, l, c } of sides) {
      const dx = q[0] - p[0], dz = q[1] - p[1], x = c[0] - m[0], z = c[1] - m[1]
      xx += l * (x * x + (dx * dx) / 12); zz += l * (z * z + (dz * dz) / 12); xz += l * (x * z + (dx * dz) / 12)
      area += (p[0] * q[1] - q[0] * p[1]) / 2
    }
    const a = 0.5 * Math.atan2(2 * xz, xx - zz), u: XY = [Math.cos(a), Math.sin(a)]
    const at = (s: number): XY => [m[0] + u[0] * s, m[1] + u[1] * s]
    const along = ring.map((p) => (p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1])
    let lo = 0, hi = 0
    if (!river.inside(...at(0))) return []
    while (river.inside(...at(lo - 0.5)) && lo > -200) lo -= 0.5
    while (river.inside(...at(hi + 0.5)) && hi < 200) hi += 0.5
    const length = hi - lo, half = area / (Math.max(...along) - Math.min(...along)) / 2, count = bridge.arches ?? (bridge.style === 'comb' ? 1 : Math.max(1, Math.round(length / 27)))
    return [{ bridge, from: at(lo), to: at(hi), half, piers: Array.from({ length: count - 1 }, (_, i) => ((i + 1) * length) / count), thick: bridge.arches ? 2.6 : 1.2 }]
  })
}
/** Piers are solid for whatever moves along the bed, and out of the way of the bridge above. The seed tells the stone ones. */
export function piers(river: River): Block[] {
  return spans(river).flatMap(({ from, to, half, piers, thick, bridge }) => {
    const l = dist(from, to), u: XY = [(to[0] - from[0]) / l, (to[1] - from[1]) / l], tip = bridge.arches ? 1.7 : 0.4
    return piers.flatMap((s): Block[] => {
      const at = (d: number, e: number): XY => [from[0] + u[0] * (s + d) - u[1] * e, from[1] + u[1] * (s + d) + u[0] * e]
      let mid = 0, w = half
      if (!bridge.arches) {
        // Some decks bend: stand below the part that crosses here.
        const near = Array.from({ length: 61 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.5).find((e) => river.onDeck(...at(0, e)))
        if (near === undefined) return []
        let lo = near, hi = near
        while (river.onDeck(...at(0, lo - 0.5)) && lo > near - 40) lo -= 0.5
        while (river.onDeck(...at(0, hi + 0.5)) && hi < near + 40) hi += 0.5
        mid = (lo + hi) / 2
        w = Math.max(0.8, (hi - lo) / 2 - 1)
      }
      const c = at(0, mid)
      return [{ seed: Number(!!bridge.arches), base: river.bed(...c), height: -SLAB, ring: [at(-thick / 2, mid - w), at(0, mid - w - tip), at(thick / 2, mid - w), at(thick / 2, mid + w), at(0, mid + w + tip), at(-thick / 2, mid + w)] }]
    })
  })
}
/** OpenStreetMap gives no height for what is built in the garden, and the blocks beyond the walls are no guide. */
const PAVILION = 4
/** What the city extract has inside the walls goes down with the bed. Nothing grows through a bridge. */
export function sink(city: City, river: River): City {
  const low = (r: XY[]) => r.filter((p) => river.inside(...p)).length > r.length * 0.7
  return {
    ...city,
    blocks: city.blocks.map((b) => {
      if (!low(b.ring)) return b
      const base = river.bed(...b.ring[0])
      return { ...b, base, height: Math.min(b.height, PAVILION) + base }
    }),
    trees: city.trees.filter((p) => !river.inside(...p) || !(river.onDeck(...p) || river.ramp(...p) !== undefined)),
  }
}
/** Triangles laid on the bed, divided where it starts to rise so that they follow it exactly. */
export function drape(corners: XY[], river: River): XY[] {
  let list: XY[][] = []
  for (let i = 0; i < corners.length; i += 3) list.push(corners.slice(i, i + 3))
  for (const { low, high } of river.map.slopes) for (const o of [low, high]) {
    const d: XY = [high[0] - low[0], high[1] - low[1]], side = (p: XY) => (p[0] - o[0]) * d[0] + (p[1] - o[1]) * d[1]
    list = list.flatMap((t) => {
      const s = t.map(side)
      if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return [t]
      return [1, -1].flatMap((e) => {
        const part: XY[] = []
        t.forEach((p, i) => {
          const q = t[(i + 1) % 3], a = s[i] * e, b = s[(i + 1) % 3] * e
          if (a >= 0) part.push(p)
          if (a * b < 0) part.push(mix(p, q, a / (a - b)))
        })
        return part.slice(2).map((p, i) => [part[0], part[i + 1], p])
      })
    })
  }
  return list.flat()
}
