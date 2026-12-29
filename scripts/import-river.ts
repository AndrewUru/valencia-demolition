import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { cityFrom, solids } from '../src/geo/city.ts'
import { complexFrom } from '../src/geo/complex.ts'
import { contains, dist, mix, pointDistance, projection, type XY } from '../src/geo/projection.ts'
import { roadsFrom } from '../src/geo/roads.ts'
import { Network } from '../src/traffic/network.ts'

/**
 * Outline of the old riverbed of the Túria, its bridges and the ways down to it.
 * Gardens and bridges come from OpenStreetMap. The drop is one figure for the whole
 * stretch: the IGN terrain model gives between 3 and 6 m. The ways down are estimates.
 */
const { values } = parseArgs({ options: { input: { type: 'string' }, save: { type: 'string' }, output: { type: 'string', default: 'src/geo/river.json' } } })
const DEPTH = 5
const query = `[out:json][timeout:60][bbox:39.4470,-0.4180,39.4960,-0.3380];
(way["man_made"="bridge"];relation["man_made"="bridge"];way["bridge"]["highway"];way["leisure"="park"]["name"];relation["leisure"="park"]["name"];);out body;>;out skel qt;`
type Element = { type: string; id: number; lat: number; lon: number; nodes?: number[]; tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[] }
async function download() {
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'osm-city-extract/1.0' }, signal: AbortSignal.timeout(90000) })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  const text = await res.text()
  if (values.save) await writeFile(values.save, text)
  return text
}
const elements: Element[] = JSON.parse(values.input ? await readFile(values.input, 'utf8') : await download()).elements
const arts = await readFile('src/geo/arts.json', 'utf8'), { center, axis } = JSON.parse(arts)
const city = cityFrom(await readFile('src/geo/city.json', 'utf8')), links = roadsFrom(await readFile('src/geo/roads.json', 'utf8'))
const { local } = projection(center), turn = (axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const nodes = new Map<number, XY>(), ways = new Map<number, Element>()
for (const e of elements) {
  if (e.type === 'node') nodes.set(e.id, place(e.lon, e.lat))
  if (e.type === 'way') ways.set(e.id, e)
}
/** Closed outlines, joining the outer ways of a relation by their ends. */
function outlines(e: Element): XY[][] {
  const open = (e.type === 'way' ? [e.nodes!] : (e.members ?? []).filter((m) => m.role === 'outer' && ways.has(m.ref)).map((m) => ways.get(m.ref)!.nodes!)).map((l) => [...l]), done: number[][] = []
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
  return done.map((l) => l.map((id) => nodes.get(id)!))
}
function simplify(path: XY[], tolerance: number): XY[] {
  let best = tolerance, pivot = -1
  for (let i = 1; i < path.length - 1; i++) { const d = pointDistance(path[i], path[0], path.at(-1)!); if (d > best) { best = d; pivot = i } }
  return pivot < 0 ? [path[0], path.at(-1)!] : [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)]
}
const area = (r: XY[]) => r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]; return n + (p[0] * q[1] - q[0] * p[1]) / 2 }, 0)
/** Open ring with positive area. */
function ring(points: XY[], tolerance: number): XY[] {
  const closed = dist(points[0], points.at(-1)!) < 0.01 ? points : [...points, points[0]]
  const far = closed.reduce((b, p, i) => (dist(p, closed[0]) > dist(closed[b], closed[0]) ? i : b), 0)
  const r = [...simplify(closed.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(closed.slice(far), tolerance).slice(0, -1)]
  return area(r) < 0 ? r.reverse() : r
}

// The bed in squares of 1.5 m, where gardens, streets and buildings can be added and taken away.
const CELL = 1.5, X0 = -5000, Z0 = -1100, W = Math.ceil(4700 / CELL), H = Math.ceil(2900 / CELL)
const cell = (p: XY): XY => [(p[0] - X0) / CELL, (p[1] - Z0) / CELL]
/** Visit the squares whose centre is inside a ring. */
function fill(points: XY[], visit: (k: number) => void) {
  const r = points.map(cell)
  for (let j = Math.max(0, Math.floor(Math.min(...r.map((p) => p[1])))); j < Math.min(H, Math.max(...r.map((p) => p[1]))); j++) {
    const cuts: number[] = []
    r.forEach(([x, y], i) => { const [u, v] = r[(i + 1) % r.length]; if (y > j + 0.5 !== v > j + 0.5) cuts.push(x + ((u - x) * (j + 0.5 - y)) / (v - y)) })
    cuts.sort((a, b) => a - b)
    for (let n = 0; n + 1 < cuts.length; n += 2) for (let i = Math.max(0, Math.ceil(cuts[n] - 0.5)); i < Math.min(W, cuts[n + 1] - 0.5); i++) visit(j * W + i)
  }
}
const strip = (a: XY, b: XY, half: number): XY[] => {
  const l = dist(a, b) || 1, u: XY = [((b[0] - a[0]) / l) * half, ((b[1] - a[1]) / l) * half]
  return [[a[0] - u[0] - u[1], a[1] - u[1] + u[0]], [b[0] + u[0] - u[1], b[1] + u[1] + u[0]], [b[0] + u[0] + u[1], b[1] + u[1] - u[0]], [a[0] - u[0] + u[1], a[1] - u[1] - u[0]]]
}
/** Squares within some distance of the marked ones. */
function grow(from: Uint8Array, reach: number) {
  // Two sweeps of a chamfer distance are exact enough for a couple of squares.
  const d = Float32Array.from(from, (v) => (v ? 0 : 1e6)), at = (k: number, i: number, o: number, w: number) => { if (i >= 0 && i < W && k + o >= 0 && k + o < d.length) d[k] = Math.min(d[k], d[k + o] + w) }
  for (let k = 0; k < d.length; k++) { const i = k % W; at(k, i - 1, -1, 1); at(k, i, -W, 1); at(k, i - 1, -W - 1, 1.41); at(k, i + 1, 1 - W, 1.41) }
  for (let k = d.length - 1; k >= 0; k--) { const i = k % W; at(k, i + 1, 1, 1); at(k, i, W, 1); at(k, i + 1, W + 1, 1.41); at(k, i - 1, W - 1, 1.41) }
  return Uint8Array.from(d, (v) => Number(v * CELL <= reach))
}
const flip = (m: Uint8Array) => m.map((v) => 1 - v)
const close = (m: Uint8Array, r: number) => flip(grow(flip(grow(m, r)), r))

/** The bed rises to the level of the Ciutat de les Arts, whose landmarks are built from it. The other end is a wall. */
const slopes: { low: XY; high: XY }[] = [
  { low: [-598, -118], high: [-546, -100] },
]
const beyond = (p: XY, { low, high }: { low: XY; high: XY }) => ((p[0] - low[0]) * (high[0] - low[0]) + (p[1] - low[1]) * (high[1] - low[1])) / dist(low, high) ** 2

const garden = new Uint8Array(W * H)
for (const e of elements) if (e.tags?.leisure === 'park' && e.tags.name?.startsWith('Jardí del Túria') && !/XIII|XVI/.test(e.tags.name)) for (const r of outlines(e)) fill(r, (k) => { garden[k] = 1 })
type Bridge = { name: string; ring: XY[]; osm: number }
const KNOWN: Record<string, { arches?: number; style: string }> = {
  "Pont dels Serrans": { arches: 9, style: 'stone' }, 'Pont de la Trinitat': { arches: 10, style: 'stone' }, 'Pont del Real': { arches: 10, style: 'stone' },
  'Pont de la Mar': { arches: 10, style: 'stone' }, 'Pont de Sant Josep': { arches: 13, style: 'stone' }, "Pont de l'Exposició": { style: 'comb' }, 'Pont de les Flors Alcaldessa Rita Barberá': { style: 'flowers' },
}
const bridges: Bridge[] = [], round = grow(garden, 25)
for (const e of elements) if (e.tags?.man_made === 'bridge') for (const r of outlines(e)) {
  let over = 0
  fill(r, (k) => { over += round[k] })
  const m = r.reduce((n, p): XY => [n[0] + p[0] / r.length, n[1] + p[1] / r.length], [0, 0] as XY)
  if (m[0] < -5000 || m[0] > -560 || m[1] > 1700 || over < 60) continue
  bridges.push({ name: e.tags.name ?? '', ring: ring(r, 0.25), osm: e.id })
}
let bed = garden.slice()
for (const b of bridges) fill(b.ring, (k) => { bed[k] = 1 })
bed = close(bed, 14)
// Streets that run beside the river, with their pavement, stay on firm ground.
const spans = elements.filter((e) => e.type === 'way' && e.tags?.highway && e.tags.bridge).map((e) => e.nodes!.map((n) => nodes.get(n)!))
const under = (p: XY) => spans.some((l) => l.some((q, i) => i && pointDistance(p, l[i - 1], q) < 3)) || bridges.some((b) => contains([...b.ring, b.ring[0]], p) || b.ring.some((q, i) => pointDistance(p, q, b.ring[(i + 1) % b.ring.length]) < 5))
const crossing: { a: XY; b: XY; half: number }[] = []
const cut = (line: XY[], half: number) => {
  for (let i = 1; i < line.length; i++) {
    const n = Math.ceil(dist(line[i - 1], line[i]) / 4)
    for (let q = 0; q < n; q++) {
      const a = mix(line[i - 1], line[i], q / n), b = mix(line[i - 1], line[i], (q + 1) / n), middle = mix(a, b, 0.5)
      const [u, v] = cell(middle).map(Math.floor), k = v * W + u
      if (u < 0 || v < 0 || u >= W || v >= H) continue
      if (under(middle)) { if (bed[k]) crossing.push({ a, b, half }) } else fill(strip(a, b, half + 1.2), (k) => { bed[k] = 0 })
    }
  }
}
for (const street of city.streets) if (!street.walk) cut(street.line, street.width / 2)
for (const l of links) cut(l.line, l.lanes * 1.65 + 0.5)
for (const b of [...city.blocks, ...solids(complexFrom(arts))]) {
  let inside = 0, all = 0
  fill(b.ring, (k) => { inside += bed[k]; all++ })
  if (inside && inside < all * 0.8) fill(b.ring, (k) => { bed[k] = 0 })
}
for (const slope of slopes) for (let k = 0; k < bed.length; k++) if (bed[k] && beyond([X0 + (k % W + 0.5) * CELL, Z0 + (Math.floor(k / W) + 0.5) * CELL], slope) > 1.02) bed[k] = 0
// Whatever a carriageway needs beyond the mapped outline of its bridge is added to it.
const decks = new Map<Bridge, XY[][]>(bridges.map((b) => [b, [b.ring]]))
{
  const deck = new Uint8Array(W * H)
  for (const b of bridges) fill(b.ring, (k) => { deck[k] = 1 })
  for (const { a, b, half } of crossing) fill(strip(a, b, half + 0.6), (k) => { deck[k] = 1 })
  // Slits between a bank and a bridge are firm ground too.
  const land = close(Uint8Array.from(bed, (v, k) => Number(!v || deck[k])), 3)
  const bank = grow(flip(bed), 5)
  for (let k = 0; k < bed.length; k++) if (land[k] && !deck[k] && bank[k]) bed[k] = 0
  // Cars cut the corners at both ends of a bridge.
  const { lanes, turns } = new Network(links), shore = grow(flip(bed), 16)
  for (const { path } of [...lanes, ...turns]) for (let s = 0; s <= path.length; s++) {
    const p = path.at(s), a: XY = [p.x - p.dx * 0.5, p.z - p.dz * 0.5], b: XY = [p.x + p.dx * 0.5, p.z + p.dz * 0.5]
    const [u, v] = cell(a).map(Math.floor)
    if (u > 3 && v > 3 && u < W - 3 && v < H - 3 && shore[v * W + u]) fill(strip(a, b, 2.6), (k) => { if (!deck[k]) bed[k] = 0 })
  }
  // Abutments reach a little under each deck, so that no slit shows at its ends.
  const under = grow(flip(bed), 3)
  for (let k = 0; k < bed.length; k++) if (deck[k] && under[k]) bed[k] = 0
}
bed = flip(close(flip(bed), 2)); bed = flip(grow(flip(bed), 2.5)); bed = grow(bed, 2.5)
{
  // Only the largest piece.
  const seen = new Uint8Array(bed.length)
  let best: number[] = []
  for (let k = 0; k < bed.length; k++) if (bed[k] && !seen[k]) {
    const list = [k]
    seen[k] = 1
    for (const q of list) for (const o of [1, -1, W, -W]) if (bed[q + o] && !seen[q + o]) { seen[q + o] = 1; list.push(q + o) }
    if (list.length > best.length) best = list
  }
  bed.fill(0)
  for (const k of best) bed[k] = 1
}
/** Outline of the squares, walked with the bed on the same side all the way. */
function trace(): XY[][] {
  const next = new Map<number, number[]>(), S = W + 1, add = (a: number, b: number) => next.set(a, [...(next.get(a) ?? []), b])
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (bed[j * W + i]) {
    const k = j * S + i
    if (!bed[(j - 1) * W + i]) add(k, k + 1)
    if (!bed[j * W + i + 1]) add(k + 1, k + 1 + S)
    if (!bed[(j + 1) * W + i]) add(k + 1 + S, k + S)
    if (!bed[j * W + i - 1]) add(k + S, k)
  }
  const out: XY[][] = []
  while (next.size) {
    const first = next.keys().next().value!, path: XY[] = []
    for (let k = first; next.has(k); ) {
      path.push([X0 + (k % S) * CELL, Z0 + Math.floor(k / S) * CELL])
      const l = next.get(k)!, n = l.pop()!
      if (!l.length) next.delete(k)
      k = n
    }
    // Middles of the steps lie closer to the real wall than their corners.
    out.push(path.map((p, i) => mix(p, path[(i + 1) % path.length], 0.5)))
  }
  return out.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))
}
const traced = trace(), outline = ring(traced[0], 1.1), closed = [...outline, outline[0]], within = (p: XY) => contains(closed, p)
/** Islands inside the bed, such as a street that ends there, would need walls of their own. */
const holes = traced.slice(1).map((r) => Math.round(Math.abs(area(r))))

// Strips of carriageway outside the mapped outline of their bridge, straight from bank to bank.
const extra: { a: XY; b: XY; half: number }[] = []
for (const q of crossing) {
  const m = mix(q.a, q.b, 0.5), inDeck = (p: XY) => bridges.some((b) => contains([...b.ring, b.ring[0]], p))
  if (strip(q.a, q.b, q.half + 0.5).every((p) => inDeck(p) || !within(p))) continue
  const last = extra.at(-1)
  if (last && last.half === q.half && dist(last.b, q.a) < 0.05) last.b = q.b
  else extra.push({ ...q })
  const owner = bridges.reduce((a, b) => { const d = (w: Bridge) => Math.min(...w.ring.map((p, i) => pointDistance(m, p, w.ring[(i + 1) % w.ring.length]))); return d(b) < d(a) ? b : a })
  Object.assign(extra.at(-1)!, { owner })
}
for (const q of extra as (typeof extra[number] & { owner: Bridge })[]) decks.get(q.owner)!.push(ring(strip(q.a, q.b, q.half + 0.6), 0.01))

// Ways down: a landing beside the wall and a slope along it, where the wall is straight and a street is close.
const LANDING = 14, RUN = 48, WIDE = 7
type Ramp = { at: XY; along: XY; in: XY }
const options: (Ramp & { score: number })[] = []
let run = 0
const total = outline.reduce((n, p, i) => n + dist(p, outline[(i + 1) % outline.length]), 0)
const along = (d: number): { p: XY; u: XY } => {
  d = ((d % total) + total) % total
  for (let i = 0; ; i++) { const a = outline[i], b = outline[(i + 1) % outline.length], l = dist(a, b); if (d <= l) return { p: mix(a, b, d / (l || 1)), u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; d -= l }
}
const inDeck = (p: XY, margin: number) => [...decks.values()].flat().some((r) => contains([...r, r[0]], p) || r.some((q, i) => pointDistance(p, q, r[(i + 1) % r.length]) < margin))
const beside = (p: XY) => outline.some((q) => Math.abs(q[0] - p[0]) < 90 && Math.abs(q[1] - p[1]) < 90)
const nearBlocks = city.blocks.filter((b) => beside(b.ring[0])), nearLinks = links.filter((l) => l.line.some(beside))
const street = (p: XY) => Math.min(...nearLinks.map((l) => (Math.abs(l.line[0][0] - p[0]) > 400 ? 1e3 : Math.min(...l.line.slice(1).map((q, i) => pointDistance(p, l.line[i], q)) ) - l.lanes * 1.65)))
const solid = (p: XY) => nearBlocks.some((b) => Math.abs(b.ring[0][0] - p[0]) < 120 && Math.abs(b.ring[0][1] - p[1]) < 120 && (contains([...b.ring, b.ring[0]], p) || b.ring.some((q, i) => pointDistance(p, q, b.ring[(i + 1) % b.ring.length]) < 1.5)))
for (; run < total; run += 9) for (const way of [1, -1]) {
  const a = along(run).p, b = along(run + way * (LANDING + RUN)).p, l = dist(a, b)
  if (l < LANDING + RUN - 0.6) continue
  const u: XY = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  let v: XY = [-u[1], u[0]]
  if (!within([a[0] + u[0] * 5 + v[0] * 5, a[1] + u[1] * 5 + v[1] * 5])) v = [-v[0], -v[1]]
  const at = (s: number, w: number): XY => [a[0] + u[0] * s + v[0] * w, a[1] + u[1] * s + v[1] * w]
  let good = true
  for (let s = 0; good && s <= LANDING + RUN + 12; s += 2) {
    good = within(at(s, 1.3)) && within(at(s, WIDE + 6)) && !inDeck(at(s, WIDE / 2), WIDE / 2 + 2)
    if (good && s <= LANDING + RUN) good = !within(at(s, -1.3))
    if (good && s <= LANDING) good = !within(at(s, -4))
  }
  for (let s = 0; good && s <= LANDING + RUN + 12; s += 4) good = !solid(at(s, WIDE / 2)) && (s > LANDING || (!solid(at(s, -2)) && !solid(at(s, -5))))
  if (!good || slopes.some((q) => { const t = beyond(at(30, 0), q); return t > -1.5 && dist(at(30, 0), q.low) < 200 })) continue
  const d = street(at(LANDING / 2, 0))
  if (d > 14) continue
  options.push({ at: a, along: u, in: v, score: d })
}
const ramps: Ramp[] = []
// The first one serves the riverbed of Serrans; the rest are spread along both banks.
options.sort((a, b) => dist(a.at, [-3176, -760]) - dist(b.at, [-3176, -760]))
for (const o of options) if (ramps.every((r) => dist(r.at, o.at) > 430)) ramps.push({ at: o.at, along: o.along, in: o.in })

const r2 = (v: number) => Math.round(v * 100) / 100, tidy = (p: XY): XY => [r2(p[0]), r2(p[1])]
const text = JSON.stringify({
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/', terrain: 'Desnivel estimado a partir de MDT05 2015-2021 CC-BY 4.0 scne.es',
  depth: DEPTH, outline: outline.map(tidy), slopes, landing: LANDING, run: RUN, wide: WIDE,
  bridges: bridges.map((b) => ({ osm: b.osm, name: b.name, ...(KNOWN[b.name] ?? { style: 'girder' }), rings: decks.get(b)!.map((r) => r.map(tidy)) })),
  ramps: ramps.map((r) => ({ at: tidy(r.at), along: r.along.map((v) => Math.round(v * 1e5) / 1e5), in: r.in.map((v) => Math.round(v * 1e5) / 1e5) })),
}) + '\n'
await writeFile(values.output, text)
console.log({ points: outline.length, from: Math.min(...outline.map((p) => p[0])), to: Math.max(...outline.map((p) => p[0])), area: Math.round(area(outline)), holes, bridges: bridges.map((b) => `${b.name} ${decks.get(b)!.length}`), options: options.length, ramps: ramps.map((r) => r.at.map(Math.round).join()), bytes: text.length })
