import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { contains, projection, type XY } from '../src/geo/projection.ts'

/**
 * Extracts the outlines of the City of Arts and Sciences from OpenStreetMap and
 * writes them in the frame of the complex: metres, origin at the centre of the
 * Hemisfèric, X along the main axis towards the south-east and Z to the south-west.
 */
const { values } = parseArgs({
  options: { input: { type: 'string' }, output: { type: 'string', default: 'src/geo/arts.json' } },
})
const url = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=-0.3600,39.4510,-0.3440,39.4600'
type Way = { type: string; id: number; lat: number; lon: number; nodes: number[]; tags?: Record<string, string> }
async function download() {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Valencia-Demolition-MapEditor/0.2 (individual game sector)' },
    signal: AbortSignal.timeout(60000),
  })
  if (!res.ok) throw Error('OpenStreetMap HTTP ' + res.status)
  return res.json()
}
const elements: Way[] = (values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()).elements
const nodes = new Map<number, XY>(), ways = new Map<number, Way>()
for (const e of elements) {
  if (e.type === 'node') nodes.set(e.id, [e.lon, e.lat])
  if (e.type === 'way') ways.set(e.id, e)
}
const HEMISFERIC = 23433774
const outline = ways.get(HEMISFERIC)?.nodes.map((id) => nodes.get(id)!)
if (!outline) throw Error('No aparece el Hemisfèric en el extracto')
const rough = projection(outline[0])
// Main axis: direction and midpoint of the narrowest box around the Hemisfèric.
const flat = outline.map(rough.local)
let best = { width: Infinity, angle: 0, x: 0, z: 0 }
for (let i = 0; i < 1800; i++) {
  const angle = (i / 1800) * Math.PI, c = Math.cos(angle), s = Math.sin(angle)
  const along = flat.map(([x, z]) => x * c + z * s), across = flat.map(([x, z]) => z * c - x * s)
  const width = Math.max(...across) - Math.min(...across)
  if (width >= best.width) continue
  const u = (Math.max(...along) + Math.min(...along)) / 2, v = (Math.max(...across) + Math.min(...across)) / 2
  best = { width, angle, x: u * c - v * s, z: u * s + v * c }
}
const center = rough.geo([best.x, best.z]), { local } = projection(center)
const sign = Math.cos(best.angle) < 0 ? -1 : 1
const c = Math.cos(best.angle) * sign, s = Math.sin(best.angle) * sign
const place = (id: number): XY => {
  const [x, z] = local(nodes.get(id)!)
  return [Math.round((x * c + z * s) * 10) / 10, Math.round((z * c - x * s) * 10) / 10]
}
const named: Record<number, string> = {
  [HEMISFERIC]: 'hemisferic', 23433773: 'palau', 23433775: 'museu', 23433784: 'umbracle',
  37523471: 'agora', 738978512: 'assut', 738981357: 'montolivet',
}
type Shape = { osm: number; kind: string; name?: string; height?: number; base?: number; width?: number; ring: XY[] }
const shapes: Shape[] = []
for (const w of ways.values()) {
  const t = w.tags ?? {}
  const closed = w.nodes[0] === w.nodes.at(-1)
  let kind = named[w.id]
  if (!kind && closed && t.natural === 'water') kind = 'water'
  if (!kind && closed && (t.landuse === 'grass' || ['garden', 'park'].includes(t.leisure))) kind = 'green'
  if (!kind || w.nodes.some((id) => !nodes.has(id))) continue
  const ring = w.nodes.map(place)
  const near = ring.every(([x, z]) => x > -420 && x < 760 && Math.abs(z) < 330)
  if (!named[w.id] && !near) continue
  shapes.push({ osm: w.id, kind, ...(Number(t.height) > 0 ? { height: Number(t.height) } : {}), ring })
}

// Streets and blocks around both ends of the Pont de l'Assut de l'Or.
const span = (ring: XY[]) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }
}
const lanes: Record<string, number> = { primary: 3, secondary: 2, tertiary: 2, residential: 2 }
const rings: Way[][] = []
for (const w of ways.values()) {
  const t = w.tags ?? {}
  if (!(t.highway in lanes) || t.tunnel || t.bridge || w.nodes.some((id) => !nodes.has(id))) continue
  if (['roundabout', 'circular'].includes(t.junction)) {
    // Arcs of one roundabout share their end nodes.
    const joined = rings.filter((r) => r.some((v) => v.nodes.some((n) => w.nodes.includes(n))))
    for (const r of joined) rings.splice(rings.indexOf(r), 1)
    rings.push([w, ...joined.flat()])
    continue
  }
  // Keep the stretch inside the frame, one point beyond its border at most.
  const all = w.nodes.map(place), inside = all.map(([x, z]) => x > -420 && x < 760 && Math.abs(z) < 640)
  const ring = all.filter((_, i) => inside[i] || inside[i - 1] || inside[i + 1])
  if (inside.some(Boolean) && ring.length > 1) shapes.push({ osm: w.id, kind: 'road',
    width: Math.round((Number(t.lanes) || lanes[t.highway]) * 33 + 10) / 10, ring })
}
for (const r of rings) {
  const arc = r.flatMap((w) => w.nodes.map(place)), { x, z, w, d } = span(arc)
  if (Math.min(w, d) < 60 || x < -460 || x > 760 || Math.abs(z) > 640) continue
  shapes.push({ osm: Math.min(...r.map((v) => v.id)), kind: 'roundabout', width: Math.round((w + d) * 5) / 20, ring: [[Math.round(x * 10) / 10, Math.round(z * 10) / 10]] })
}
const AQUA = 1270179785, aqua = ways.get(AQUA)!.nodes.map(place)
const estimated: Record<number, number> = { 158684012: 27, 158593755: 13, 1283628813: 9 }
for (const w of ways.values()) {
  const t = w.tags ?? {}
  if (named[w.id] || w.nodes[0] !== w.nodes.at(-1) || w.nodes.some((id) => !nodes.has(id))) continue
  const ring = w.nodes.map(place), { x, z, w: wide, d: deep } = span(ring)
  // Aqua is mapped by parts with their own floors; the rest, by whole buildings.
  const part = !!t['building:part'] && contains(aqua, [x, z])
  if (!part && (!t.building || ['no', 'construction'].includes(t.building) || contains(aqua, [x, z]))) continue
  if (Math.min(wide, deep) < 8 || x < 60 || x > 720 || !(z > -600 && z < -325 || z > 190 && z < 640)) continue
  const floors = Number(t['building:levels'])
  const height = Number(t.height) || estimated[w.id] || (floors ? floors * (part ? 4 : 3.3) : 20)
  shapes.push({ osm: w.id, kind: 'building', ...(t.name ? { name: t.name } : {}), height: Math.round(height * 10) / 10,
    ...(Number(t['building:min_level']) > 0.9 ? { base: 4 } : {}), ring })
}
for (const id of Object.keys(named)) if (!shapes.some((v) => v.osm === Number(id))) throw Error('Falta la vía ' + id)
shapes.sort((a, b) => a.kind.localeCompare(b.kind) || a.osm - b.osm)
await writeFile(values.output, JSON.stringify({
  source: '© OpenStreetMap contributors',
  license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  center: center.map((v) => Number(v.toFixed(7))),
  /** Clockwise from east, in degrees. */
  axis: Number(((Math.atan2(s, c) * 180) / Math.PI).toFixed(2)),
  shapes,
}) + '\n')
console.log(values.output, center, shapes.length, 'contornos')
