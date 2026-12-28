import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { contains, dist, pointDistance, projection, type XY } from '../src/geo/projection.ts'
import { GROUNDS, Packer, type Ground } from '../src/geo/city.ts'

/**
 * Blocks, streets, parks and trees of central València from OpenStreetMap, in the
 * frame of the complex. Whatever the detailed map of the complex or a modelled
 * landmark already covers is left out.
 */
const { values } = parseArgs({
  options: { input: { type: 'string' }, output: { type: 'string', default: 'src/geo/city.json' } },
})
const BOX = '39.4470,-0.4060,39.4960,-0.3380'
const query = `[out:json][timeout:170][bbox:${BOX}];
(way["building"];relation["building"]["type"="multipolygon"];
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"];
way["leisure"~"^(park|garden|pitch|stadium)$"];relation["leisure"~"^(park|garden)$"];way["landuse"~"^(grass|forest)$"];
way["natural"="water"];relation["natural"="water"];node["natural"="tree"];);out body;>;out skel qt;`
type Element = {
  type: string; id: number; lat: number; lon: number; nodes?: number[]
  tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[]
}
async function download() {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }),
    headers: { 'User-Agent': 'osm-city-extract/1.0' }, signal: AbortSignal.timeout(180000),
  })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  return res.json()
}
const elements: Element[] = (values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()).elements
const arts = JSON.parse(await readFile('src/geo/arts.json', 'utf8'))
const garden = JSON.parse(await readFile('src/geo/garden.json', 'utf8'))
const { local } = projection(arts.center), turn = (arts.axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const nodes = new Map<number, XY>(), ways = new Map<number, Element>()
for (const e of elements) {
  if (e.type === 'node') nodes.set(e.id, place(e.lon, e.lat))
  if (e.type === 'way' && !ways.get(e.id)?.tags) ways.set(e.id, e)
}
const [south, west, north, east] = BOX.split(',').map(Number)
const corners = [[west, south], [west, north], [east, south], [east, north]].map(([u, v]) => place(u, v))
const bounds = {
  x0: Math.round(Math.min(...corners.map((p) => p[0]))), x1: Math.round(Math.max(...corners.map((p) => p[0]))),
  z0: Math.round(Math.min(...corners.map((p) => p[1]))), z1: Math.round(Math.max(...corners.map((p) => p[1]))),
}

function simplify(path: XY[], tolerance: number): XY[] {
  if (path.length < 3) return path
  let best = tolerance, pivot = -1
  for (let i = 1; i < path.length - 1; i++) {
    const d = pointDistance(path[i], path[0], path.at(-1)!)
    if (d > best) { best = d; pivot = i }
  }
  return pivot < 0 ? [path[0], path.at(-1)!] : [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)]
}
const area = (r: XY[]) => r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]; return n + (p[0] * q[1] - q[0] * p[1]) / 2 }, 0)
/** Open ring with positive area, or nothing if it is too small. */
function ring(closed: XY[], tolerance: number, least: number): XY[] | undefined {
  const far = closed.reduce((b, p, i) => (dist(p, closed[0]) > dist(closed[b], closed[0]) ? i : b), 0)
  const r = [...simplify(closed.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(closed.slice(far), tolerance).slice(0, -1)]
  if (r.length < 3 || Math.abs(area(r)) < least) return
  return area(r) < 0 ? r.reverse() : r
}
/** Closed outlines of a way, or of the outer ways of a relation joined by their ends. */
function outlines(e: Element): XY[][] {
  const lists = e.type === 'way' ? [e.nodes!] : (e.members ?? []).filter((m) => m.role === 'outer' && ways.has(m.ref)).map((m) => [...ways.get(m.ref)!.nodes!])
  const done: number[][] = [], open = lists.filter((l) => l.length > 1)
  while (open.length) {
    let line = open.pop()!
    for (let i = 0; line[0] !== line.at(-1) && i < open.length; i++) {
      const next = open[i]
      if (next[0] === line.at(-1)) line = [...line, ...next.slice(1)]
      else if (next.at(-1) === line.at(-1)) line = [...line, ...next.reverse().slice(1)]
      else continue
      open.splice(i, 1); i = -1
    }
    if (line[0] === line.at(-1) && line.length > 3) done.push(line)
  }
  return done.map((l) => l.map((id) => nodes.get(id)!)).filter((r) => r.every(Boolean))
}
const middle = (r: XY[]): XY => [r.reduce((n, p) => n + p[0], 0) / r.length, r.reduce((n, p) => n + p[1], 0) / r.length]

/** Modelled landmarks: town hall, Mestalla, Nou Mestalla and Torres de Serrans. */
const LANDMARKS = [11174923, 8082830, 7893215, 9281502]
const reserved = LANDMARKS.flatMap((id) => outlines(elements.find((e) => e.id === id && e.tags)!))
const named: XY[][] = arts.shapes.filter((v: { kind: string }) => !['road', 'roundabout', 'green', 'water'].includes(v.kind)).map((v: { ring: XY[] }) => v.ring)
const detailed = new Set<number>(arts.shapes.map((v: { osm: number }) => v.osm))
const inArts = ([x, z]: XY) => x > -420 && x < 760 && Math.abs(z) < 640
const gardenTrees: XY[] = garden.trees.map((t: number[]) => [t[0], t[1]])
const inGarden = ([x, z]: XY) => x > -450 && x < 890 && z > -500 && z < 340
const covered = [...named, ...reserved].map((o) => ({ path: [...o, o[0]], at: middle(o), reach: Math.max(...o.map((p) => dist(p, middle(o)))) }))
const taken = (r: XY[]) => {
  const points = [middle(r), ...r]
  return covered.some((o) => dist(points[0], o.at) < o.reach + 150 && points.some((p) => contains(o.path, p)))
}

type Raw = { ring: XY[]; at: XY; height?: number }
const raw: Raw[] = []
for (const e of elements) {
  const t = e.tags
  if (!t?.building || e.type === 'node' || detailed.has(e.id) || ['no', 'roof', 'ruins', 'construction', 'kiosk'].includes(t.building)) continue
  for (const closed of outlines(e)) {
    const r = ring(closed, 0.45, 24)
    if (!r || taken(r)) continue
    const levels = Number(t['building:levels'])
    raw.push({ ring: r, at: middle(r), height: parseFloat(t.height) || (levels > 0 ? levels * 3.2 + 1 : undefined) })
  }
}
// Heights nobody has mapped follow the known ones around them.
const around = new Map<string, number[]>()
const cell = ([x, z]: XY) => Math.floor(x / 160) + ',' + Math.floor(z / 160)
for (const b of raw) if (b.height) around.set(cell(b.at), [...(around.get(cell(b.at)) ?? []), b.height])
const blocks = new Packer()
let known = 0, points = 0
raw.sort((a, b) => cell(a.at).localeCompare(cell(b.at)))
for (const b of raw) {
  const near = around.get(cell(b.at))?.sort((x, y) => x - y)
  if (b.height) known++
  const small = Math.abs(area(b.ring)) < 60
  const height = b.height ?? (small ? 4 : near ? near[Math.floor(near.length / 2)] : 16)
  blocks.count(Math.round(Math.min(120, Math.max(3, height)) * 2))
  blocks.line(b.ring)
  points += b.ring.length
}

const lanes: Record<string, number> = { motorway: 3, trunk: 3, primary: 3, secondary: 2, tertiary: 2 }
const streets = new Packer()
let stretches = 0
for (const e of elements) {
  const t = e.tags
  if (e.type !== 'way' || !t?.highway || t.tunnel === 'yes' || t.area === 'yes' || Number(t.layer) < 0) continue
  const kind = t.highway.replace('_link', ''), walk = ['pedestrian', 'living_street'].includes(kind)
  const width = walk ? 5 : (Number(t.lanes) || (t.highway.endsWith('_link') ? 1 : lanes[kind] ?? (t.oneway === 'yes' ? 1 : 2))) * 3.3 + 1
  let line: XY[] = []
  const flush = () => {
    if (line.length > 1) { streets.count(Math.round(width * 10) * 2 + Number(walk)); streets.line(simplify(line, 0.4)); stretches++ }
    line = []
  }
  const path = e.nodes!.map((id) => nodes.get(id)!)
  path.forEach((p, i) => {
    if (i && inArts(p) && inArts(path[i - 1])) { flush(); line = [p] } else line.push(p)
  })
  flush()
}

const grounds = new Packer(), counts: Record<string, number> = {}
const layers: [Ground, (t: Record<string, string>) => boolean][] = [
  ['park', (t) => t.leisure === 'park'],
  ['grass', (t) => t.leisure === 'garden' || t.landuse === 'grass' || t.landuse === 'forest'],
  ['pitch', (t) => t.leisure === 'pitch'],
  ['water', (t) => t.natural === 'water'],
]
for (const [kind, test] of layers)
  for (const e of elements) {
    if (!e.tags || e.type === 'node' || !test(e.tags)) continue
    for (const closed of outlines(e)) {
      const r = ring(closed, kind === 'park' ? 1 : 0.6, 40)
      if (!r || r.every(inGarden)) continue
      grounds.count(GROUNDS.indexOf(kind)); grounds.line(r)
      counts[kind] = (counts[kind] ?? 0) + 1
    }
  }

const trees = new Packer()
const near = new Set(gardenTrees.map((p) => Math.round(p[0] / 4) + ',' + Math.round(p[1] / 4)))
const wood = elements.filter((e) => e.type === 'node' && e.tags?.natural === 'tree').map((e) => nodes.get(e.id)!)
  .filter((p) => !inGarden(p) && !near.has(Math.round(p[0] / 4) + ',' + Math.round(p[1] / 4)) && !reserved.some((o) => contains(o, p)))
const order = new Map(wood.map((p) => [p, cell(p)]))
wood.sort((a, b) => order.get(a)!.localeCompare(order.get(b)!) || a[0] - b[0])
for (const p of wood) trees.point(p)

const text = JSON.stringify({
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/', bounds,
  blocks: blocks.text, streets: streets.text, grounds: grounds.text, trees: trees.text,
}) + '\n'
await writeFile(values.output, text)
console.log({ bounds, blocks: raw.length, known, points, stretches, counts, trees: wood.length, bytes: text.length })
