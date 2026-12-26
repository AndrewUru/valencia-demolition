import { clamp, random } from '../config.ts'
import { contains, dist, mix, pointDistance, projection, type XY } from './projection.ts'

export const turn = 1.124
// Keep the crane's +X axis along the long side of the empty plot.
export const toSite = ([x, z]: XY): XY => [
  x * Math.cos(turn) + z * Math.sin(turn),
  z * Math.cos(turn) - x * Math.sin(turn),
]
export const toNorth = ([x, z]: XY): XY => [
  x * Math.cos(turn) - z * Math.sin(turn),
  z * Math.cos(turn) + x * Math.sin(turn),
]

type Props = {
  kind: 'building' | 'road' | 'green' | 'lot' | 'parking' | 'tree'
  use?: string
  name?: string
  lanes?: number
  width?: number
  levels?: number
  height?: number
  crossing?: number
}
type Geometry =
  | { type: 'Polygon'; coordinates: XY[][] }
  | { type: 'LineString'; coordinates: XY[] }
  | { type: 'Point'; coordinates: XY }
type GeoJson = {
  type: 'FeatureCollection'
  center: XY
  side: number
  features: { id: string; properties: Props; geometry: Geometry }[]
}
export type Block = {
  id: string
  path: XY[]
  holes: XY[][]
  height: number
  residential: boolean
  distance: number
  variant: number
}
export type Road = {
  path: XY[]
  use: string
  name: string
  width: number
  walk: boolean
  cycle: boolean
  crossing: boolean
}
export type Plot = { path: XY[]; kind: string }
export type Item = { kind: 'lamp' | 'car' | 'tree'; at: XY; yaw: number; seed: number }
export type Sector = { center: XY; blocks: Block[]; roads: Road[]; plots: Plot[]; items: Item[] }
export function lineDistance(p: XY, path: XY[]) {
  let d = Infinity
  for (let i = 1; i < path.length; i++) d = Math.min(d, pointDistance(p, path[i - 1], path[i]))
  return d
}
export function sectorFrom(raw: string): Sector {
  const geo = JSON.parse(raw) as GeoJson
  if (geo.type !== 'FeatureCollection' || geo.side !== 500) throw Error('Sector incompatible')
  const { local } = projection(geo.center)
  const sector: Sector = { center: geo.center, blocks: [], roads: [], plots: [], items: [] }
  const { blocks, roads, plots, items } = sector
  for (const { id, geometry: g, properties: p } of geo.features) {
    if (g.type === 'Polygon') {
      const [path, ...holes] = g.coordinates.map((r) => r.map(local))
      if (p.kind === 'building') {
        const distance = lineDistance([0, 0], path)
        const variant = Number(id.split('/')[1]) % 7
        const residential = p.use === 'residential' || (p.levels ?? 0) > 3
        const estimate = p.levels
          ? residential
            ? 3.04 * p.levels + 0.9
            : 4.2 * p.levels + 1.6
          : distance < 65
            ? 5.85 + variant * 0.17
            : 6.5 + variant * 0.83
        const height = clamp(p.height ?? estimate, 3, 65)
        blocks.push({ id, path, holes, height, residential, distance, variant })
      } else plots.push({ path, kind: p.kind })
    } else if (g.type === 'LineString') {
      const use = p.use!,
        walk = ['pedestrian', 'footway', 'path'].includes(use),
        cycle = use === 'cycleway'
      const width =
        p.width ??
        (walk
          ? 1.8
          : cycle
            ? 2.1
            : use === 'service'
              ? 4.4
              : use === 'busway'
                ? 3.5
                : use.startsWith('primary')
                  ? (p.lanes ?? 2) * 3.25
                  : 7.6)
      roads.push({
        path: g.coordinates.map(local),
        name: p.name ?? '',
        width: clamp(width, 1, 18),
        use,
        walk,
        cycle,
        crossing: !!p.crossing,
      })
    } else if (g.type === 'Point')
      items.push({ kind: 'tree', at: local(g.coordinates), yaw: 0, seed: items.length })
  }
  populate(sector)
  return sector
}

function populate({ roads, blocks, items }: Sector) {
  const rnd = random(714)
  const main = roads.filter((r) => !r.walk && !r.cycle)
  for (const way of main) {
    if (way.use === 'service' || way.use === 'busway') continue
    for (let i = 1; i < way.path.length; i++) {
      const a = way.path[i - 1],
        b = way.path[i],
        length = dist(a, b)
      const yaw = Math.atan2(a[1] - b[1], b[0] - a[0])
      for (let m = 6; m < length - 4; m += 8) {
        const [x, z] = mix(a, b, m / length)
        for (const side of [-1, 1]) {
          const u = rnd(),
            kind = u < 0.24 ? 'lamp' : u < 0.62 ? 'tree' : 'car'
          if (kind === 'car' && way.use !== 'residential') continue
          const offset = (way.width / 2 + (kind === 'car' ? -1.07 : kind === 'tree' ? 1.5 : 0.6)) * side
          const at: XY = [x + Math.sin(yaw) * offset, z + Math.cos(yaw) * offset]
          if (at.some((t) => Math.abs(t) > 247)) continue
          const [sx, sz] = toSite(at)
          if (Math.abs(sx) < 23 && Math.abs(sz) < 14) continue
          // Keep the first view of the crane and the facade unobstructed.
          if (kind !== 'car' && sz > 14 && sz < 34 && sx > -12 && sx < 23) continue
          if (blocks.some((q) => contains(q.path, at) || lineDistance(at, q.path) < 1.55)) continue
          if (
            roads.some(
              (r) =>
                r !== way &&
                (!r.walk || r.crossing) &&
                lineDistance(at, r.path) < r.width / 2 + (kind === 'car' ? 2.4 : 0.4),
            )
          )
            continue
          if (items.some((p) => dist(p.at, at) < 4)) continue
          items.push({ kind, at, yaw: yaw + (side > 0 ? 0 : Math.PI), seed: Math.floor(rnd() * 1000) })
        }
      }
    }
  }
}
