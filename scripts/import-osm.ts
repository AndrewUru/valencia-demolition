import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { half, inside, projection, type XY, type Bounds } from '../src/geo/projection.ts'
import { clipRing, clipRoad } from './clip.ts'

type Tags = Record<string, string>
type Element = {
  type: 'node' | 'way' | 'relation'
  id: number
  tags?: Tags
  nodes?: number[]
  lat: number
  lon: number
  members?: { ref: number; role: string; type: string }[]
}
const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    output: { type: 'string', default: 'src/geo/vara.geojson' },
    bbox: { type: 'string', default: '-0.40980,39.45570,-0.40185,39.46160' },
    center: { type: 'string' },
  },
})
const bbox = values.bbox.split(',').map(Number) as Bounds
const [w, s, e, n] = bbox
if (
  bbox.length !== 4 ||
  !bbox.every(Number.isFinite) ||
  !(w < e && s < n && w >= -180 && e <= 180 && s >= -85 && n <= 85) ||
  e - w > 0.025 ||
  n - s > 0.025
)
  throw Error('Usa un bbox local en orden oeste,sur,este,norte (hasta 0,025° por eje).')
const center: XY = values.center ? (values.center.split(',').map(Number) as XY) : [(w + e) / 2, (s + n) / 2]
if (center.length !== 2 || !center.every(Number.isFinite)) throw Error('Centro incorrecto')
const { local, geo } = projection(center)
const bounds: Bounds = [...geo([-half, half]), ...geo([half, -half])]
const fits = (a: number, b: number, c: number, d: number) =>
  a <= bounds[0] && b <= bounds[1] && c >= bounds[2] && d >= bounds[3]
if (!fits(...bbox)) throw Error('El bbox debe abarcar el sector completo de 500 m.')
const url = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=' + bbox.join(',')
async function download() {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Valencia-Demolition-MapEditor/0.2 (individual game sector)' },
    signal: AbortSignal.timeout(60000),
  })
  if (!res.ok) throw Error('OpenStreetMap HTTP ' + res.status)
  return res.json()
}
const data = values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()
const b = data.bounds
if (!b || !fits(b.minlon, b.minlat, b.maxlon, b.maxlat)) throw Error('El extracto no cubre todo el sector.')
const elements: Element[] = data.elements
const nodes = new Map<number, XY>(),
  ways = new Map<number, Element>()
for (const o of elements) {
  if (o.type === 'node') nodes.set(o.id, local([o.lon, o.lat]))
  if (o.type === 'way') ways.set(o.id, o)
}
const features: unknown[] = []
const round = (v: number) => Number(v.toFixed(8))
const coord = (p: XY) => geo(p).map(round)
type Attributes = Record<string, string | number>
function emit(o: Element, type: string, coordinates: unknown, properties: Attributes) {
  const segment = properties.segment === undefined ? '' : '/' + properties.segment
  features.push({
    type: 'Feature',
    id: o.type + '/' + o.id + segment,
    properties,
    geometry: { type, coordinates },
  })
}
const roads = [
  'primary',
  'primary_link',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'service',
  'living_street',
  'busway',
  'pedestrian',
  'cycleway',
  'footway',
  'path',
]
function areaTags(t: Tags) {
  if (t.building && !['no', 'roof', 'ruins'].includes(t.building)) {
    const p: Attributes = { kind: 'building', use: t.building }
    if (Number(t['building:levels']) > 0) p.levels = Number(t['building:levels'])
    const h = t.height?.match(/^([0-9.]+)\s*m?$/)
    if (h && Number(h[1]) > 0) p.height = Number(h[1])
    return p
  }
  if (
    ['grass', 'meadow', 'forest'].includes(t.landuse) ||
    ['park', 'garden'].includes(t.leisure) ||
    t.natural === 'wood'
  )
    return { kind: 'green' }
  if (t.amenity === 'parking') return { kind: 'parking' }
  if (t.landuse === 'brownfield') return { kind: 'lot' }
}
const ring = (o: Element) => clipRing((o.nodes ?? []).map((id) => nodes.get(id)!))
const consumed = new Set<number>()
for (const o of elements) {
  const t = o.tags ?? {}
  if (o.type !== 'relation' || t.type !== 'multipolygon' || !t.building) continue
  const parts = o.members ?? [],
    outer = parts.filter((m) => m.role === 'outer')
  if (outer.length !== 1 || parts.some((m) => !ways.has(m.ref))) continue
  const outline = ring(ways.get(outer[0].ref)!)
  if (!outline.length) continue
  const holes = parts
    .filter((m) => m.role === 'inner')
    .map((m) => ring(ways.get(m.ref)!).reverse())
    .filter((r) => r.length)
  const props = areaTags(t)
  if (props) {
    emit(
      o,
      'Polygon',
      [outline, ...holes].map((r) => r.map(coord)),
      props,
    )
    for (const m of parts) consumed.add(m.ref)
  }
}
for (const o of elements) {
  const t = o.tags
  if (!t) continue
  if (o.type === 'node') {
    const point = nodes.get(o.id)!
    if (inside(point) && t.natural === 'tree') emit(o, 'Point', coord(point), { kind: 'tree' })
    continue
  }
  if (o.type !== 'way' || consumed.has(o.id)) continue
  const props = areaTags(t)
  if (props) {
    const shape = ring(o)
    if (shape.length) emit(o, 'Polygon', [shape.map(coord)], props)
  } else if (roads.includes(t.highway) && t.area !== 'yes' && t.tunnel !== 'yes') {
    const stretches = clipRoad(o.nodes!.map((i) => nodes.get(i)!))
    stretches.forEach((v, segment) => {
      const p: Attributes = { kind: 'road', use: t.highway, segment }
      if (t.name) p.name = t.name
      if (Number(t.lanes) > 0) p.lanes = Number(t.lanes)
      if (Number(t.width) > 0) p.width = Number(t.width)
      if (t.footway === 'crossing') p.crossing = 1
      emit(o, 'LineString', v.map(coord), p)
    })
  }
}
if (!features.length) throw Error('Extracto vacío')
const sector = {
  type: 'FeatureCollection',
  bbox: bounds.map(round),
  center,
  side: 500,
  source: '© OpenStreetMap contributors',
  license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  attribution: 'https://www.openstreetmap.org/copyright',
  features,
}
await writeFile(values.output, JSON.stringify(sector) + '\n')
console.log(values.output, center, features.length, 'geometrías')
