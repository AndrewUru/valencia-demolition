import type { Block } from '../geo/city.ts'
import { contains, dist, pointDistance, type XY } from '../geo/projection.ts'
import type { RailMap } from '../geo/rail.ts'
import { MOUTH, type Route } from './route.ts'

/** Height of the platforms; machines climb them like a kerb. */
export const PLATFORM = 0.5
export type Portal = { x: number; z: number; dx: number; dz: number; blocks: Block[] }
const turned = (ring: XY[]) => (ring.reduce((n, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return n + x * v - u * z }, 0) < 0 ? [...ring].reverse() : ring)
/** Outline of a line with some width. */
export function strip(line: XY[], half: number): XY[] {
  const side = line.map((_, i): XY => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = dist(a, b) || 1; return [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half] })
  return turned([...line.map((p, i): XY => [p[0] + side[i][0], p[1] + side[i][1]]), ...line.map((p, i): XY => [p[0] - side[i][0], p[1] - side[i][1]]).reverse()])
}
/** Platforms beside a track on the surface. The others belong to underground stations. */
export function platforms(map: RailMap): { ring: XY[]; kind: 'rail' | 'metro' | 'tram'; track: XY; ave: boolean }[] {
  const open = map.tracks.filter((t) => t.level >= 0), fast = map.lines.filter((l) => l.system === 'ave')
  const areas = map.platforms.filter((p) => p.closed)
  return map.platforms.flatMap(({ closed, line }) => {
    // Some edges are mapped again over the area of their platform.
    if (!closed && areas.some((a) => line.filter((p) => contains([...a.line, a.line[0]], p) || a.line.some((q, i) => i > 0 && pointDistance(p, a.line[i - 1], q) < 1.6)).length > line.length / 2)) return []
    const pts = closed && dist(line[0], line.at(-1)!) < 0.1 ? line.slice(0, -1) : line, mid: XY = [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length]
    let best = Infinity, kind: 'rail' | 'metro' | 'tram' = 'rail', track: XY = mid
    for (const t of open) for (let i = 1; i < t.line.length; i++) for (const p of [mid, pts[0]]) {
      const d = pointDistance(p, t.line[i - 1], t.line[i])
      if (d < best) { best = d; kind = t.kind; track = t.line[i] }
    }
    if (best > 9 || pts.length < 2) return []
    const ave = fast.some((l) => l.points.some((p, i) => i > 0 && pointDistance(mid, l.points[i - 1], p) < 9))
    return [{ ring: closed && pts.length > 2 ? turned(pts) : strip(pts, 1.5), kind, track, ave }]
  })
}
/** Covered ramps where the lines go underground. `street` tells which spots must stay open to traffic. */
export function portals(routes: Route[], street: (x: number, z: number) => boolean): Portal[] {
  const out: Portal[] = []
  for (const r of routes) for (const u of r.under) for (const [real, s, way] of [[u.in, u.s0, 1], [u.out, u.s1, -1]] as const) {
    if (!real) continue
    const p = r.path.at(s), dx = p.dx * way, dz = p.dz * way
    if (out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1)) continue
    const blocks: Block[] = []
    // Solid in steps, as high as the wedge, and only where no lane passes.
    for (let d = 0; d < MOUTH - 6; d += 6) {
      const a = r.path.at(s + way * d), b = r.path.at(s + way * (d + 6))
      if (street(a.x, a.z) || street(b.x, b.z) || street((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
      blocks.push({ seed: 0, height: 5.2 * (1 - d / MOUTH), ring: strip([[a.x, a.z], [b.x, b.z]], 2.3) })
    }
    out.push({ x: p.x, z: p.z, dx, dz, blocks })
  }
  return out
}
/** Whether something stands on the surface tracks. */
export function onRails(map: RailMap, reach = 2.4) {
  const cells = new Map<string, XY[]>(), key = (x: number, z: number) => Math.floor(x / 10) + ',' + Math.floor(z / 10)
  for (const t of map.tracks) if (t.level >= 0) for (let i = 1; i < t.line.length; i++) {
    const a = t.line[i - 1], b = t.line[i], n = Math.max(1, Math.ceil(dist(a, b) / 2))
    for (let k = 0; k <= n; k++) { const p: XY = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], l = cells.get(key(...p)); if (l) l.push(p); else cells.set(key(...p), [p]) }
  }
  return (x: number, z: number) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (cells.get(key(x + i * 10, z + j * 10))?.some((p) => Math.hypot(p[0] - x, p[1] - z) < reach)) return true
    return false
  }
}
