import type { Block, City } from '../geo/city.ts'
import type { Flyover } from '../geo/flyover.ts'
import type { River } from '../geo/river.ts'
import type { XY } from '../geo/projection.ts'
import type { Underpasses } from '../geo/underpass.ts'
import { clamp, type Point } from '../config.ts'

const CELL = 40
/** Solid but indestructible blocks of the city, found through a square grid. */
export class Town {
  private cells = new Map<number, Block[]>()
  readonly bounds: City['bounds']
  /** Trench of the old river, if the city has one. Without it all the ground is at zero. */
  readonly river?: River
  /** Roads that go below the streets, if there are any. */
  readonly passes?: Underpasses
  readonly bridge?: Flyover
  /** Trains near the machine: walls that move. */
  movers: Block[] = []
  constructor({ blocks, bounds, river, passes, bridge }: Pick<City, 'blocks' | 'bounds'> & { river?: River; passes?: Underpasses; bridge?: Flyover }) {
    this.river = river
    this.passes = passes
    this.bridge = bridge
    this.bounds = bounds
    for (const b of bridge ? blocks.concat(bridge.columns) : blocks) {
      const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1])
      for (let i = this.cell(Math.min(...xs)); i <= this.cell(Math.max(...xs)); i++)
        for (let j = this.cell(Math.min(...zs)); j <= this.cell(Math.max(...zs)); j++) {
          const list = this.cells.get(this.key(i, j))
          if (list) list.push(b)
          else this.cells.set(this.key(i, j), [b])
        }
    }
  }
  private cell(v: number) { return Math.floor(v / CELL) }
  private key(i: number, j: number) { return (i + 5000) * 10000 + j + 5000 }
  /** Static blocks in the grid cells touched by a search area. */
  near(x: number, z: number, r: number) {
    const found = new Set<Block>()
    for (let i = this.cell(x - r); i <= this.cell(x + r); i++)
      for (let j = this.cell(z - r); j <= this.cell(z + r); j++)
        for (const b of this.cells.get(this.key(i, j)) ?? []) found.add(b)
    return found
  }
  /** Highest ground, deck or roof under a point that is no higher than `from`. */
  height(x: number, z: number, from = Infinity) {
    const road = this.passes?.height(x, z, from)
    if (road !== undefined) return road
    let top = this.bridge?.height(x, z, from) ?? this.river?.height(x, z, from) ?? 0
    for (const b of this.cells.get(this.key(this.cell(x), this.cell(z))) ?? [])
      if (b.height > top && b.height <= from && inside(b.ring, x, z)) top = b.height
    return top
  }
  /** Nearest free centre for a circle that clears obstacles up to `low`, half a metre above what it stands on; nothing when it already fits. */
  push(x: number, z: number, radius: number, low = 0.5): XY | undefined {
    const { x0, x1, z0, z1 } = this.bounds
    // What stands on the streets is out of reach from a road below them.
    if (this.passes?.under(x, z, low - 0.5)) return this.passes.push(x, z, radius, low - 0.5)
    const start: XY = [x, z]
    // Neighbouring walls may push back and forth, so settle in a few rounds.
    for (let round = 0; round < 8; round++) {
      const from: XY = [x, z]
      x = clamp(x, x0 + radius, x1 - radius); z = clamp(z, z0 + radius, z1 - radius)
      const kept = this.river?.push(x, z, radius, low - 0.5)
      if (kept) [x, z] = kept
      const beside = this.passes?.push(x, z, radius, low - 0.5)
      if (beside) [x, z] = beside
      const rail = this.bridge?.push(x, z, radius, low - 0.5)
      if (rail) [x, z] = rail
      for (const b of [...this.near(x, z, radius), ...this.movers]) {
        if (b.height <= low) continue
        const n = b.ring.length
        let best = Infinity, px = 0, pz = 0, nx = 0, nz = 0
        for (let i = 0; i < n; i++) {
          const [ax, az] = b.ring[i], [bx, bz] = b.ring[(i + 1) % n], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1
          const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz)
          // Rings have positive area, so outwards is to the right of each edge.
          if (d < best) { best = d; px = qx; pz = qz; const l = Math.sqrt(l2); nx = dz / l; nz = -dx / l }
        }
        const within = inside(b.ring, x, z)
        if (!within && best >= radius) continue
        if (!within && best > 1e-6) { nx = (x - px) / best; nz = (z - pz) / best }
        x = px + nx * (radius + 0.01); z = pz + nz * (radius + 0.01)
      }
      if (x === from[0] && z === from[1]) break
    }
    return x === start[0] && z === start[1] ? undefined : [x, z]
  }
  /** Distance to the first wall or roof along a line. `dir` must have length one. */
  ray(from: Point, dir: Point, max: number): number | undefined {
    const flat = Math.hypot(dir.x, dir.z)
    let best = max, hit = false
    const deep = this.passes?.ray(from, dir, max), foot = deep !== undefined && from.y < 0 ? 0 : -Infinity
    const ground = deep ?? (this.river ? this.river.ray(from, dir, max) : dir.y < 0 && from.y >= 0 ? -from.y / dir.y : undefined)
    if (ground !== undefined && ground < best) { best = ground; hit = true }
    const deck = this.bridge?.ray(from, dir, best)
    if (deck !== undefined && deck < best) { best = deck; hit = true }
    const seen = new Set<Block>()
    let i = this.cell(from.x), j = this.cell(from.z)
    const si = Math.sign(dir.x), sj = Math.sign(dir.z)
    const next = (v: number, c: number, d: number) => (d ? ((c + (d > 0 ? 1 : 0)) * CELL - v) / d : Infinity)
    let ti = next(from.x, i, dir.x), tj = next(from.z, j, dir.z)
    const meet = (list: Block[]) => {
      for (const b of list) {
        if (seen.has(b)) continue
        seen.add(b)
        const n = b.ring.length
        for (let k = 0; k < n; k++) {
          const [ax, az] = b.ring[k], [bx, bz] = b.ring[(k + 1) % n], ex = bx - ax, ez = bz - az, det = dir.x * ez - dir.z * ex
          if (Math.abs(det) < 1e-9) continue
          const t = ((ax - from.x) * ez - (az - from.z) * ex) / det, u = ((ax - from.x) * dir.z - (az - from.z) * dir.x) / det
          if (t < 0 || t >= best || u < 0 || u > 1 || from.y + dir.y * t > b.height || from.y + dir.y * t < (b.base ?? foot)) continue
          best = t; hit = true
        }
        if (dir.y < 0 && from.y > b.height) {
          const t = (b.height - from.y) / dir.y
          if (t < best && inside(b.ring, from.x + dir.x * t, from.z + dir.z * t)) { best = t; hit = true }
        }
      }
    }
    meet(this.movers)
    for (let entry = 0; entry <= best; ) {
      meet(this.cells.get(this.key(i, j)) ?? [])
      if (flat < 1e-6) break
      if (ti < tj) { entry = ti; i += si; ti = next(from.x, i, dir.x) } else { entry = tj; j += sj; tj = next(from.z, j, dir.z) }
    }
    return hit ? best : undefined
  }
}
function inside(ring: XY[], x: number, z: number) {
  let yes = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) yes = !yes
  }
  return yes
}
