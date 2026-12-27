import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { COVERS, TREES, type Area, type Cover, type GardenMap, type Hedge, type Path, type Pool, type Tree } from '../src/geo/garden.ts'
import { contains, pointDistance, projection, type XY } from '../src/geo/projection.ts'
import { simplify } from './clip.ts'

/**
 * Gardens, water, paths, hedges and trees around the complex, from the same
 * OpenStreetMap extract and in the same frame as import-arts.ts. Crowns that
 * nobody has mapped come from scripts/measure-trees.py.
 */
const { values } = parseArgs({
  options: {
    input: { type: 'string' }, arts: { type: 'string', default: 'src/geo/arts.json' },
    crowns: { type: 'string', default: 'src/geo/crowns.json' }, output: { type: 'string', default: 'src/geo/garden.json' },
  },
})
if (!values.input) throw Error('Indica con --input el extracto JSON de OpenStreetMap')
type Element = { type: string; id: number; lat: number; lon: number; nodes: number[]; tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[] }
const elements: Element[] = JSON.parse(await readFile(values.input, 'utf8')).elements
const arts = JSON.parse(await readFile(values.arts, 'utf8'))
const crowns = JSON.parse(await readFile(values.crowns, 'utf8'))
const { local } = projection(arts.center), angle = (arts.axis * Math.PI) / 180, c = Math.cos(angle), s = Math.sin(angle)
const nodes = new Map(elements.filter((e) => e.type === 'node').map((e) => [e.id, e]))
const ways = new Map(elements.filter((e) => e.type === 'way').map((e) => [e.id, e]))
const round = (v: number) => Math.round(v * 10) / 10
const place = (e: { lon: number; lat: number }): XY => {
  const [x, z] = local([e.lon, e.lat])
  return [round(x * c + z * s), round(z * c - x * s)]
}
const line = (w: Element) => w.nodes.flatMap((id) => (nodes.has(id) ? [place(nodes.get(id)!)] : []))
const limits = { x0: -450, x1: 900, z0: -500, z1: 340 }
const within = ([x, z]: XY) => x > limits.x0 && x < limits.x1 && z > limits.z0 && z < limits.z1
const shape = (kind: string) => arts.shapes.find((v: { kind: string }) => v.kind === kind).ring as XY[]

/** Join member ways end to end; the ends of an open outline are joined by a straight line. */
function outlines(ids: number[]): XY[][] {
  const left = ids.flatMap((id) => (ways.has(id) ? [[...ways.get(id)!.nodes]] : [])), done: number[][] = []
  while (left.length) {
    const ring = left.pop()!
    for (let i = 0; ring[0] !== ring.at(-1) && i < left.length; i++) {
      const part = left[i]
      if (part[0] !== ring.at(-1) && part.at(-1) !== ring.at(-1)) continue
      if (part[0] !== ring.at(-1)) part.reverse()
      ring.push(...part.slice(1))
      left.splice(i, 1)
      i = -1
    }
    if (ring[0] !== ring.at(-1)) ring.push(ring[0])
    done.push(ring)
  }
  return done.map((ring) => line({ nodes: ring } as Element)).filter((r) => r.length > 3)
}
/** Cut a ring by the frame of the map. */
function clip(ring: XY[]): XY[] {
  let out = ring.slice(0, -1)
  for (const [axis, limit, sign] of [[0, limits.x0, -1], [0, limits.x1, 1], [1, limits.z0, -1], [1, limits.z1, 1]]) {
    const points = out
    out = []
    points.forEach((b, i) => {
      const a = points.at(i - 1)!, from = sign * a[axis] <= sign * limit, to = sign * b[axis] <= sign * limit
      if (from !== to) {
        const t = (limit - a[axis]) / (b[axis] - a[axis])
        out.push([round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)])
      }
      if (to) out.push(b)
    })
  }
  return out.length < 3 ? [] : simplify([...out, out[0]], 0.12)
}
const cover = (t: Record<string, string>): Cover | undefined =>
  t.natural === 'sand' ? 'sand' : t.natural === 'bare_rock' ? 'rock' : t.landuse === 'forest' || t.natural === 'wood' ? 'forest'
    : t.landuse === 'grass' ? 'grass' : t.leisure === 'garden' ? 'garden' : t.leisure === 'park' ? 'park' : undefined

const areas: Area[] = [], water: Pool[] = [], paths: Path[] = [], hedges: Hedge[] = []
const RIVERBED = [143066564, 165275644, 171159528].map((id) => line(ways.get(id)!))
const add = (id: number, t: Record<string, string>, outer: XY[], inner: XY[][] = []) => {
  const wet = t.natural === 'water', kind = cover(t), ring = clip(outer)
  if ((!wet && !kind) || ring.length < 4) return
  const holes = inner.map(clip).filter((r) => r.length > 3 && contains(outer, r[0]))
  const extra = holes.length ? { holes } : {}
  // The new channel of the river and everything lying in its old bed is deep and dark.
  if (wet) water.push({ osm: id, deep: id === 4787619 || RIVERBED.some((r) => contains(r, ring[0])) || t.name === 'Lago vivo', ring, ...extra })
  else areas.push({ osm: id, kind: kind!, ring, ...extra })
}
// Ground that OpenStreetMap leaves blank, read off the PNOA orthophoto.
const PLOT: XY[] = [[466, 145], [520, 126], [640, 90], [760, 52], [900, 14], [900, 207], [760, 190], [620, 170], [520, 154], [466, 145]]
const OCEAN: XY[] = [[536, -60], [552, -118], [640, -190], [760, -232], [872, -185], [884, -62], [742, 2], [590, 58], [558, 62], [540, 0], [536, -60]]
areas.push({ osm: 0, kind: 'park', ring: PLOT })
for (const w of ways.values()) {
  const t = w.tags ?? {}
  if (t.natural || t.landuse || t.leisure) if (w.nodes[0] === w.nodes.at(-1)) add(w.id, t, line(w))
  const at = line(w)
  if (t.barrier === 'hedge' && at.some(within)) hedges.push({ osm: w.id, height: Number(t.height) || 1.1, line: simplify(at, 0.12) })
  const cycle = t.highway === 'cycleway'
  if (!cycle && !['footway', 'pedestrian', 'path', 'steps', 'track'].includes(t.highway)) continue
  if (t.tunnel || t.area === 'yes' || ['sidewalk', 'crossing', 'traffic_island'].includes(t.footway) || !at.some(within)) continue
  const bridge = !!t.bridge
  // Bridges over the stream only: the others are decks of the objectives.
  if (bridge && !RIVERBED.some((r) => at.every((p) => contains(r, p)))) continue
  const kept = simplify(at.filter((p, i) => within(p) || (at[i - 1] && within(at[i - 1])) || (at[i + 1] && within(at[i + 1]))), 0.12)
  if (kept.length > 1) paths.push({ osm: w.id, kind: bridge ? 'bridge' : cycle ? 'cycle' : 'foot', width: Number(t.width) || (cycle ? 2.6 : 3), line: kept })
}
for (const r of elements) {
  const t = r.tags ?? {}
  if (r.type !== 'relation' || !r.members || t.type !== 'multipolygon') continue
  const ids = (role: string) => r.members!.filter((m) => m.type === 'way' && m.role === role).map((m) => m.ref)
  if (ids('outer').some((id) => !ways.has(id))) continue
  const inner = outlines(ids('inner'))
  for (const outer of outlines(ids('outer'))) add(r.id, t, outer, inner)
}
// On the paved squares there is no path to tell apart from the ground.
const planted = (p: Path) => p.line.some((q, i) => i > 0 && areas.some((a) => contains(a.ring, [(q[0] + p.line[i - 1][0]) / 2, (q[1] + p.line[i - 1][1]) / 2])))
// Paths drawn along the deck of a bridge would run under it.
const decks = [shape('assut'), shape('montolivet')]
const built = ['palau', 'hemisferic', 'museu', 'agora', 'assut', 'montolivet'].map(shape)
const blocks: XY[][] = arts.shapes.filter((v: { kind: string }) => v.kind === 'building').map((v: { ring: XY[] }) => v.ring)
const umbracle = shape('umbracle')

const trees: Tree[] = []
const pond = water.filter((w) => [143071960, 143071951].includes(w.osm)).map((w) => w.ring)
const pools = water.filter((w) => !w.deep).map((w) => w.ring)
/** Species are not mapped. Palms, planters and pines follow what the orthophoto and photographs show, area by area. */
function species([x, z]: XY, seed: number): [number, number] {
  const vary = (a: number, b: number) => round(a + (b - a) * ((Math.abs(seed) % 97) / 96))
  const palm = TREES.indexOf('palm'), cypress = TREES.indexOf('cypress'), pine = TREES.indexOf('pine')
  if (pond.some((r) => contains(r, [x, z]))) return [vary(2, 2.6), palm]
  if (pools.some((r) => contains(r, [x, z]))) return [vary(0.9, 1.1), cypress]
  if (contains(umbracle, [x, z]) || (z > -78 && z < -60 && x > -215 && x < 95)) return [vary(2.2, 2.8), palm]
  if ((z > 40 && z < 136 && x > -350 && x < 330) || (z > 78 && z < 125 && x > 405 && x < 545)) return [vary(2.1, 2.7), palm]
  if (RIVERBED.some((r) => contains(r, [x, z]))) return [vary(2.6, 4.2), seed % 5 === 0 ? pine : 0]
  return [vary(2.7, 3.6), 0]
}
type Street = { kind: string; width: number; ring: XY[] }
const streets: Street[] = arts.shapes.filter((v: Street) => v.kind === 'road' || v.kind === 'roundabout')
/** Carriageways are drawn with estimated widths, so some kerbside trees would stand on them. */
const onRoad = (p: XY) => streets.some(({ kind, width, ring }) => {
  if (kind === 'road') return ring.some((b, i) => i > 0 && pointDistance(p, ring[i - 1], b) < width / 2 + 0.3)
  const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1])
  return d > Math.max(width - 23, width * 0.4) - 0.5 && d < width + 6.5
})
const plant = (p: XY, seed: number, radius?: number) => {
  if (!within(p) || built.some((r) => contains(r, p)) || blocks.some((r) => contains(r, p)) || onRoad(p)) return
  const [r, kind] = species(p, seed)
  const island = !!radius && contains(OCEAN, p) && seed % 3 !== 0
  trees.push([p[0], p[1], island ? Math.min(3, radius) : radius ?? r, island ? TREES.indexOf('palm') : radius && kind ? (seed % 5 === 0 ? TREES.indexOf('pine') : 0) : kind])
}
for (const n of nodes.values()) if (n.tags?.natural === 'tree') plant(place(n), n.id)
crowns.trees.forEach(([x, z, r]: number[], i: number) => plant([x, z], i * 7 + 3, r))

areas.sort((a, b) => COVERS.indexOf(a.kind) - COVERS.indexOf(b.kind) || a.osm - b.osm)
const byId = (a: { osm: number }, b: { osm: number }) => a.osm - b.osm
const map: GardenMap = {
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/', crowns: crowns.source,
  areas, water: water.sort(byId), hedges: hedges.sort(byId),
  paths: paths.filter((p) => (p.kind === 'bridge' || planted(p)) && !p.line.every((q) => decks.some((d) => contains(d, q)))).sort(byId),
  trees: trees.sort((a, b) => a[0] - b[0] || a[1] - b[1]),
}
const text = JSON.stringify(map) + '\n'
await writeFile(values.output, text)
console.log(values.output, text.length, 'bytes;', areas.length, 'zonas,', water.length, 'láminas,', map.paths.length, 'caminos,', hedges.length, 'setos,', trees.length, 'árboles', TREES.map((k, i) => `${k} ${trees.filter((t) => t[3] === i).length}`).join(', '))
