import * as T from 'three'
import type { City } from '../geo/city.ts'
import { contains, pointDistance, type XY } from '../geo/projection.ts'
import type { Link } from '../geo/roads.ts'
import { Network, Path } from '../traffic/network.ts'
import { grain } from './grain.ts'
import { pavingPhoto } from './photo-surfaces.ts'

const TILE = 180, GRADE = -.05, TOP = .10
type V3 = [number, number, number]
type Road = { a: XY; b: XY; half: number }
type Building = { ring: XY[] }
type Tile = { x: number; z: number; sheet?: Sheet; mesh?: T.Mesh }

/** Local queries keep scenery construction independent of the number of city blocks. */
class Grid<V> {
  private cells = new Map<string, V[]>()
  add(x0: number, z0: number, x1: number, z1: number, value: V) {
    for (let x = Math.floor(x0 / 40); x <= Math.floor(x1 / 40); x++)
      for (let z = Math.floor(z0 / 40); z <= Math.floor(z1 / 40); z++) {
        const key = x + ',' + z, list = this.cells.get(key)
        if (list) list.push(value)
        else this.cells.set(key, [value])
      }
  }
  at([x, z]: XY) { return this.cells.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)) ?? [] }
  clear() { this.cells.clear() }
}

/** All solid surfaces and paint in a cell share one mesh and one material. */
class Sheet {
  position: number[] = []
  normal: number[] = []
  color: number[] = []
  surface: number[] = []
  private tint = new T.Color()
  quad(points: V3[], hex: number, surface = 0) {
    const [a, b, c] = points, ab = new T.Vector3().subVectors(new T.Vector3(...b), new T.Vector3(...a))
    const n = ab.cross(new T.Vector3().subVectors(new T.Vector3(...c), new T.Vector3(...a))).normalize()
    this.tint.setHex(hex)
    for (const i of points.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      this.position.push(...points[i]); this.normal.push(n.x, n.y, n.z)
      this.color.push(this.tint.r, this.tint.g, this.tint.b); this.surface.push(surface)
    }
  }
  /** Horizontal ribbon and its two visible kerb faces, with all faces wound outward. */
  strip(a: XY, b: XY, c: XY, d: XY, hex: number, raised: boolean, surface = 0, levels?: [number, number]) {
    const y = raised ? TOP : GRADE + (surface === 1 ? .022 : .015), [y0, y1] = levels ?? [y, y]
    this.quad([[a[0], y0, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y0, d[1]]], hex, surface)
    if (!raised && !levels) return
    this.quad([[a[0], GRADE, a[1]], [b[0], GRADE, b[1]], [b[0], y1, b[1]], [a[0], y0, a[1]]], 0xaaa79c)
    this.quad([[c[0], GRADE, c[1]], [d[0], GRADE, d[1]], [d[0], y0, d[1]], [c[0], y1, c[1]]], 0xb4b0a5)
    // Closed ends also make gaps for side streets and dropped kerbs visible.
    this.quad([[d[0], GRADE, d[1]], [a[0], GRADE, a[1]], [a[0], y0, a[1]], [d[0], y0, d[1]]], 0xb4b0a5)
    this.quad([[b[0], GRADE, b[1]], [c[0], GRADE, c[1]], [c[0], y1, c[1]], [b[0], y1, b[1]]], 0xb4b0a5)
  }
  mesh() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(Int8Array.from(this.normal, (v) => Math.round(v * 127)), 3, true))
    geometry.setAttribute('color', new T.BufferAttribute(Uint8Array.from(this.color, (v) => Math.round(v * 255)), 3, true))
    geometry.setAttribute('surface', new T.Uint8BufferAttribute(this.surface, 1))
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'street-detail'
    mesh.receiveShadow = true
    mesh.renderOrder = 1.7
    return mesh
  }
}

const paving = typeof document === 'undefined' ? grain.value : new T.TextureLoader().load(pavingPhoto)
if (typeof document !== 'undefined') {
  paving.colorSpace = T.SRGBColorSpace
  paving.wrapS = paving.wrapT = T.RepeatWrapping
  paving.anisotropy = 4
}
const material = new T.MeshLambertMaterial({ vertexColors: true })
material.onBeforeCompile = (s) => {
  s.uniforms.paving = { value: paving }; s.uniforms.grain = grain
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float surface; varying float vSurface; varying vec2 vPlan;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvSurface = surface; vPlan = position.xz;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vSurface; varying vec2 vPlan; uniform sampler2D paving; uniform sampler2D grain;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (vSurface < .5) {
        float photo = dot(texture2D(paving, vPlan * .18).rgb, vec3(.2126, .7152, .0722));
        diffuseColor.rgb *= clamp(.7 + photo * 1.2, .7, 1.2);
      } else if (vSurface > 1.5) diffuseColor.rgb *= .91 + .16 * texture2D(grain, vPlan * .09).g;`)
}

/** A physical carriageway is shared by the links of its two traffic directions. */
function unique(links: Link[]) {
  const seen = new Set<string>()
  return links.filter((l) => {
    const path = new Path(l.line), mid = path.at(path.length / 2)
    const key = [Math.min(l.from, l.to), Math.max(l.from, l.to), Math.round(mid.x), Math.round(mid.z)].join(',')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * First street-level pass for the active road network. Layouts are estimates:
 * OSM supplies centre lines and lanes, not surveyed sidewalks, parking or cycle tracks.
 * No physical obstacles are added; the 15 cm kerbs are visual scenery.
 */
export class RoadDetail {
  readonly group = new T.Group()
  readonly counts = { sidewalks: 0, crossings: 0, parking: 0, cycle: 0, arrows: 0 }
  private tiles = new Map<string, Tile>()
  private roads = new Grid<Road>()
  private buildings = new Grid<Building>()
  /** Whether there is street under a point, and not the riverbed. */
  private firm: (p: XY) => boolean
  constructor(city: City, net: Network, centre: XY = [-3085, -650], reach = 650, firm: (p: XY) => boolean = () => true) {
    this.firm = firm
    const near = ([x, z]: XY) => Math.hypot(x - centre[0], z - centre[1]) < reach
    const scope = net.links.filter((l) => l.line.every(near)), included = new Set(scope.map((l) => l.id))
    for (const b of city.blocks) {
      const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1])
      if (Math.max(...xs) < centre[0] - reach - 40 || Math.min(...xs) > centre[0] + reach + 40 || Math.max(...zs) < centre[1] - reach - 40 || Math.min(...zs) > centre[1] + reach + 40) continue
      this.buildings.add(Math.min(...xs) - .3, Math.min(...zs) - .3, Math.max(...xs) + .3, Math.max(...zs) + .3, { ring: [...b.ring, b.ring[0]] })
    }
    for (const street of city.streets) if (!street.walk)
      for (let i = 1; i < street.line.length; i++) {
        const a = street.line[i - 1], b = street.line[i]
        if (Math.max(a[0], b[0]) < centre[0] - reach - 40 || Math.min(a[0], b[0]) > centre[0] + reach + 40 || Math.max(a[1], b[1]) < centre[1] - reach - 40 || Math.min(a[1], b[1]) > centre[1] + reach + 40) continue
        this.addRoad(a, b, street.width / 2)
      }
    const links = unique(scope), touching = new Map<number, Link[]>()
    for (const l of links) {
      // What runs under a roof takes no room in the street.
      const path = l.bore?.axis, open = path && l.bore ? [path.cut(0, l.bore.map.covered[0]), path.cut(l.bore.map.covered[1], path.length)] : [l.line]
      for (const line of open) for (let i = 1; i < line.length; i++) this.addRoad(line[i - 1], line[i], l.lanes * 1.65 + .5)
      for (const id of [l.from, l.to]) touching.set(id, [...(touching.get(id) ?? []), l])
    }
    for (const link of links) {
      // Its ramps have walls instead of pavements.
      if (link.bore || link.bridge) continue
      const path = new Path(link.line), half = link.lanes * 1.65 + .5
      if (path.length < 15) continue
      const lanes = net.of[link.id], start = lanes[0]?.path.at(0), end = lanes[0]?.path.at(lanes[0].path.length)
      const from = Math.max(2, start ? path.near(start.x, start.z).s : 2)
      const to = Math.min(path.length - 2, end ? path.near(end.x, end.z).s : path.length - 2)
      const crossings: number[] = []
      const cycleSegments: { s: number; to: number; side: number }[] = []
      for (const [id, at] of [[link.from, from + 2], [link.to, to - 2]]) {
        if ((touching.get(id)?.length ?? 0) < 3 || to - from < 18 || at < 4 || path.length - at < 4) continue
        if (this.crossing(path, at, half)) { crossings.push(at); this.counts.crossings++ }
      }
      const cuts = [from, to]
      for (let s = from + 5; s < to; s += 5) cuts.push(s)
      for (const crossing of crossings) for (const offset of [-4, -2, 2, 4]) if (crossing + offset > from && crossing + offset < to) cuts.push(crossing + offset)
      const samples = [...new Set(cuts)].sort((a, b) => a - b)
      const elevation = (s: number) => crossings.reduce((y, c) => Math.min(y, GRADE + .015 + .135 * Math.max(0, Math.min(1, (Math.abs(s - c) - 2) / 2))), TOP)
      // Short pieces allow side-street openings, dropped kerbs and smooth ramps.
      for (let i = 1; i < samples.length; i++) {
        const s = samples[i - 1], endS = samples[i], nearCrossing = crossings.some((c) => s < c + 2.5 && endS > c - 2.5)
        if (endS - s < .05) continue
        for (const side of [-1, 1]) {
          const cycle = link.rank >= 3 && link.lanes >= 4
          const parking = !cycle && link.rank <= 2 && path.length > 55
          const extra = cycle ? 2 : parking ? 2.2 : 0
          const inside = half + .4 + extra, outside = inside + 1.8
          const points = this.corners(path, s, endS, side * inside, side * outside)
          if (!this.free(points)) continue
          const sheet = this.sheet(points[0])
          sheet.strip(...points, 0xc3bdb0, true, 0, [elevation(s), elevation(endS)])
          this.counts.sidewalks++
          // A separate track is outside the traffic carriageway, never on a live lane.
          if (cycle && !nearCrossing) {
            const track = this.corners(path, s, endS, side * (half + .45), side * (half + 2.05))
            if (this.free(track)) cycleSegments.push({ s, to: endS, side })
          }
        }
      }
      for (const crossing of crossings) for (const side of [-1, 1]) {
        const extra = link.rank >= 3 && link.lanes >= 4 ? 2 : link.rank <= 2 && path.length > 55 ? 2.2 : 0
        const landing = this.corners(path, crossing - 1.6, crossing + 1.6, side * (half + .18), side * (half + .4 + extra + 1.8))
        if (this.free(landing)) this.sheet(landing[0]).strip(...landing, 0xc3bdb0, false)
      }
      // Avoid isolated red patches: only retain uninterrupted runs of at least 25 m.
      for (const side of [-1, 1]) {
        const segments = cycleSegments.filter((c) => c.side === side), runs: typeof segments[] = []
        for (const segment of segments) {
          const last = runs.at(-1)
          if (last && Math.abs(last.at(-1)!.to - segment.s) < .01) last.push(segment)
          else runs.push([segment])
        }
        for (const run of runs) {
          if (run.at(-1)!.to - run[0].s < 25) continue
          for (const { s, to } of run) {
            const track = this.corners(path, s, to, side * (half + .45), side * (half + 2.05))
            this.sheet(track[0]).strip(...track, 0x9b5146, false, 2)
            const edge = side * (half + .5)
            this.paint(path, s, to, edge - .04, edge + .04)
            this.counts.cycle++
          }
        }
      }
      if (link.rank <= 2 && path.length > 55) {
        for (let s = from + 10; s < to - 12; s += 6)
          for (const side of [-1, 1]) {
            const points = this.corners(path, s, s + 5.4, side * (half + .45), side * (half + 2.45))
            if (!this.free(points) || crossings.some((c) => Math.abs(c - s) < 10)) continue
            this.sheet(points[0]).strip(...points, 0x57595a, false, 2)
            this.parking(path, s, half, side); this.counts.parking++
          }
      }
    }
    // Direction arrows use the actual lane paths, so opposite directions agree with traffic.
    for (const lane of net.lanes) if (included.has(lane.link.id) && lane.path.length > 45) {
      this.arrow(lane.path, lane.path.length * .5); this.counts.arrows++
    }
    for (const tile of this.tiles.values()) {
      tile.mesh = tile.sheet!.mesh(); tile.mesh.visible = false
      this.group.add(tile.mesh)
      // Typed GPU buffers retain the data; free the temporary construction arrays.
      delete tile.sheet
    }
    this.roads.clear(); this.buildings.clear()
    this.group.name = 'serrans-road-detail'
  }
  private addRoad(a: XY, b: XY, half: number) {
    this.roads.add(Math.min(a[0], b[0]) - half - .2, Math.min(a[1], b[1]) - half - .2, Math.max(a[0], b[0]) + half + .2, Math.max(a[1], b[1]) + half + .2, { a, b, half })
  }
  private sheet([x, z]: XY) {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + ',' + j
    let tile = this.tiles.get(key)
    if (!tile) this.tiles.set(key, tile = { x: (i + .5) * TILE, z: (j + .5) * TILE, sheet: new Sheet() })
    return tile.sheet!
  }
  private clearBuilding(p: XY) {
    return this.buildings.at(p).every((b) => !contains(b.ring, p) && b.ring.every((a, i) => !i || pointDistance(p, b.ring[i - 1], a) > .25))
  }
  private free(points: XY[]) {
    const samples = [...points, ...points.map((a, i): XY => { const b = points[(i + 1) % points.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] })]
    return samples.every((p) => this.firm(p) && this.clearBuilding(p) && this.roads.at(p).every((r) => pointDistance(p, r.a, r.b) > r.half + .12))
  }
  private corners(path: Path, from: number, to: number, inside: number, outside: number): [XY, XY, XY, XY] {
    const a = path.at(from), b = path.at(to)
    const shift = (p: typeof a, w: number): XY => [p.x - p.dz * w, p.z + p.dx * w]
    const points: [XY, XY, XY, XY] = [shift(a, inside), shift(b, inside), shift(b, outside), shift(a, outside)]
    // Positive orientation in plan gives downward normals in Three's x/z plane.
    if (inside < outside) points.reverse()
    return points
  }
  private paint(path: Path, from: number, to: number, inside: number, outside: number, hex = 0xe9e5d7) {
    const points = this.corners(path, from, to, inside, outside)
    this.sheet(points[0]).strip(...points, hex, false, 1)
  }
  private crossing(path: Path, s: number, half: number) {
    const corners = this.corners(path, s - 2, s + 2, -half, half)
    if (!corners.every((p) => this.clearBuilding(p))) return false
    this.sheet(corners[0]).strip(...corners, 0x565a5c, false, 2)
    for (let v = -half + .35; v < half - .4; v += 1) this.paint(path, s - 1.5, s + 1.5, v, Math.min(v + .5, half - .15))
    return true
  }
  private parking(path: Path, s: number, half: number, side: number) {
    const inner = side * (half + .45), outer = side * (half + 2.45)
    this.paint(path, s, s + .10, inner, outer)
    this.paint(path, s + 5.3, s + 5.4, inner, outer)
    this.paint(path, s, s + 5.4, outer - .05, outer + .05)
  }
  private arrow(path: Path, s: number) {
    this.paint(path, s - 1.6, s + .3, -.10, .10)
    const a = path.at(s + .9), b = path.at(s), left: XY = [b.x - b.dz * .55, b.z + b.dx * .55], right: XY = [b.x + b.dz * .55, b.z - b.dx * .55]
    const p: V3[] = [[a.x, GRADE + .015, a.z], [right[0], GRADE + .015, right[1]], [left[0], GRADE + .015, left[1]]]
    this.sheet([a.x, a.z]).quad(p, 0xe9e5d7, 1)
  }
  update(x: number, z: number) {
    for (const tile of this.tiles.values()) tile.mesh!.visible = Math.hypot(tile.x - x, tile.z - z) < 520
  }
  dispose() {
    for (const tile of this.tiles.values()) tile.mesh!.geometry.dispose()
    this.group.clear(); this.tiles.clear()
  }
}
