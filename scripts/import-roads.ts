import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { cityFrom, solids } from '../src/geo/city.ts'
import { complexFrom } from '../src/geo/complex.ts'
import { dist, mix, pointDistance, projection, type XY } from '../src/geo/projection.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { Town } from '../src/physics/town.ts'

/**
 * Driving network around the Torres de Serrans: one record for each direction of
 * each stretch between junctions, with its lanes and the stretches that may follow.
 * One-way streets, lane counts, speeds and turn bans come from OpenStreetMap.
 */
const { values } = parseArgs({
  options: {
    input: { type: 'string' }, save: { type: 'string' }, output: { type: 'string', default: 'src/geo/roads.json' },
    size: { type: 'string', default: '900' },
  },
})
const SIZE = Number(values.size)
const arts = JSON.parse(await readFile('src/geo/arts.json', 'utf8'))
const { local, geo } = projection(arts.center), turn = (arts.axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const centre = PLACEMENTS.find((p) => p.id === 'serrans')!.origin
const inZone = ([x, z]: XY) => Math.max(Math.abs(x - centre[0]), Math.abs(z - centre[1])) < SIZE

type Element = {
  type: string; id: number; lat: number; lon: number; nodes?: number[]
  tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[]
}
async function download() {
  const k = SIZE * 1.5, corners = [[-k, -k], [k, k]].map(([x, z]) => geo([(centre[0] * c - centre[1] * s) + x, (centre[0] * s + centre[1] * c) + z]))
  const box = [corners[1][1], corners[0][0], corners[0][1], corners[1][0]].map((v) => v.toFixed(5)).join()
  const query = `[out:json][timeout:60][bbox:${box}];
(way["highway"~"^(primary|secondary|tertiary|unclassified|residential|primary_link|secondary_link|tertiary_link)$"];relation["type"="restriction"];);out body;way._;>;out skel qt;`
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }),
    headers: { 'User-Agent': 'osm-road-extract/1.0' }, signal: AbortSignal.timeout(90000),
  })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  const text = await res.text()
  if (values.save) await writeFile(values.save, text)
  return JSON.parse(text)
}
const elements: Element[] = (values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()).elements
const nodes = new Map<number, XY>()
for (const e of elements) if (e.type === 'node') nodes.set(e.id, place(e.lon, e.lat))

const RANK: Record<string, number> = { primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1 }
const LANES: Record<string, number> = { primary: 3, secondary: 2, tertiary: 2 }
/** Tangles of overlapping carriageways at the edge of the zone, still to be solved by hand. */
const PENDING = ['Carrer del Pla del Real', 'Carrer de Maximilià Thous']
const closed = (t: Record<string, string>) => {
  if (PENDING.includes(t.name)) return true
  const allowed = t.motorcar ?? t.motor_vehicle ?? t.access
  return t.tunnel === 'yes' || t.area === 'yes' || Number(t.layer) < 0 || ['no', 'private', 'permit', 'psv'].includes(allowed)
}
const ways = elements.filter((e) => e.type === 'way' && e.tags?.highway && !closed(e.tags) && e.nodes!.every((n) => nodes.has(n)))

// Stretches between junctions.
const uses = new Map<number, number>()
for (const w of ways) w.nodes!.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i && i < w.nodes!.length - 1 ? 2 : 1)))
type Edge = { way: number; from: number; to: number; line: XY[]; tags: Record<string, string> }
const edges: Edge[] = []
const length = (l: XY[]) => l.reduce((n, p, i) => (i ? n + dist(p, l[i - 1]) : 0), 0)
for (const w of ways) {
  const list = w.nodes!, t = w.tags!
  let from = 0
  for (let i = 1; i < list.length; i++) {
    if (i < list.length - 1 && uses.get(list[i])! < 3) continue
    const line = list.slice(from, i + 1).map((n) => nodes.get(n)!)
    from = i
    if (!line.every(inZone)) continue
    const a = list[i - line.length + 1], b = list[i], way = w.id
    if (t.oneway !== '-1') edges.push({ way, from: a, to: b, line, tags: t })
    if (t.oneway === '-1' || !(t.oneway === 'yes' || t.junction === 'roundabout')) edges.push({ way, from: b, to: a, line: [...line].reverse(), tags: t })
  }
}
// Junctions a few metres apart, as where two carriageways cross, work as one.
const root = new Map<number, number>()
const find = (n: number): number => { const r = root.get(n) ?? n; return r === n ? n : find(r) }
const inner = (e: Edge) => length(e.line) < 14
for (const e of edges) if (inner(e)) root.set(find(e.from), find(e.to))
const outer = edges.filter((e) => find(e.from) !== find(e.to) || !inner(e))
const within = edges.filter((e) => !outer.includes(e))

const bans = elements.filter((e) => e.type === 'relation' && /^(no|only)_/.test(e.tags?.restriction ?? '')).map((r) => ({
  kind: r.tags!.restriction, from: r.members!.find((m) => m.role === 'from')?.ref, to: r.members!.find((m) => m.role === 'to')?.ref,
  via: r.members!.find((m) => m.role === 'via' && m.type === 'node')?.ref,
}))
let banned = 0
const permitted = (a: Edge, b: Edge) => {
  for (const r of bans) {
    if (r.via === undefined || r.via !== a.to || r.from !== a.way) continue
    if (r.kind.startsWith('no_') ? r.to === b.way && b.from === r.via : r.to !== b.way) { banned++; return false }
  }
  return true
}
const heading = (l: XY[], end: boolean) => {
  // Averaged over some metres, since the last stroke of a street often bends.
  const pts = end ? [...l].reverse() : l
  let far = pts[1], run = 0
  for (let i = 1; i < pts.length && run < 9; i++) { run += dist(pts[i], pts[i - 1]); far = pts[i] }
  const a = Math.atan2(far[1] - pts[0][1], far[0] - pts[0][0])
  return end ? a + Math.PI : a
}
const bend = (a: Edge, b: Edge) => { const d = heading(b.line, false) - heading(a.line, true); return Math.atan2(Math.sin(d), Math.cos(d)) }
const next = outer.map((a) => {
  const found = new Set<Edge>(), seen = new Set<number>([a.to])
  for (const queue: { at: number; last: Edge }[] = [{ at: a.to, last: a }]; queue.length; ) {
    const { at, last } = queue.shift()!
    for (const b of outer) if (b.from === at && permitted(last, b)) found.add(b)
    for (const e of within) if (e.from === at && !seen.has(e.to) && permitted(last, e)) { seen.add(e.to); queue.push({ at: e.to, last: e }) }
  }
  // Nobody turns round in the middle of a junction.
  return [...found].filter((b) => !(b.to === a.from && b.way === a.way) && Math.abs(bend(a, b)) < 2.5).map((b) => outer.indexOf(b))
})

const laneCount = (t: Record<string, string>) => Number(t.lanes) || (t.highway.endsWith('_link') ? 1 : LANES[t.highway] ?? (t.oneway === 'yes' ? 1 : 2))
const read = (name: string) => readFile('src/geo/' + name, 'utf8')
const city = cityFrom(await read('city.json')), town = new Town({ bounds: city.bounds, blocks: [...city.blocks, ...solids(complexFrom(await read('arts.json')))] })
/** A street mapped through an archway or too close to a wall is no use to cars. */
const clear = (e: Edge) => {
  for (let i = 1; i < e.line.length; i++) {
    const n = Math.ceil(dist(e.line[i], e.line[i - 1]) / 2)
    for (let k = 0; k <= n; k++) if (town.push(...mix(e.line[i - 1], e.line[i], k / n), 1.1)) return false
  }
  return true
}
const open = outer.map(clear)
// Only the largest set of stretches from which every other one can be reached: no dead ends.
function component() {
  const back = next.map(() => [] as number[])
  next.forEach((l, i) => l.forEach((j) => back[j].push(i)))
  const reach = (from: number, graph: number[][]) => {
    const seen = new Set([from])
    for (const i of seen) for (const j of graph[i]) if (open[j]) seen.add(j)
    return seen
  }
  let best = new Set<number>()
  const done = new Set<number>()
  outer.forEach((_, i) => {
    if (!open[i] || done.has(i)) return
    const ahead = reach(i, next), behind = reach(i, back), both = new Set([...ahead].filter((j) => behind.has(j)))
    both.forEach((j) => done.add(j))
    if (both.size > best.size) best = both
  })
  return best
}
const kept = [...component()].sort((a, b) => a - b), index = new Map(kept.map((i, k) => [i, k]))
function simplify(path: XY[], tolerance: number): XY[] {
  let best = tolerance, pivot = -1
  for (let i = 1; i < path.length - 1; i++) { const d = pointDistance(path[i], path[0], path.at(-1)!); if (d > best) { best = d; pivot = i } }
  return pivot < 0 ? [path[0], path.at(-1)!] : [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)]
}
const names: string[] = [], junctions: number[] = []
const id = <V>(list: V[], v: V) => { if (!list.includes(v)) list.push(v); return list.indexOf(v) }
const links = kept.map((i) => {
  const e = outer[i], t = e.tags, limit = Number(t.maxspeed) || (RANK[t.highway.replace('_link', '')] > 2 ? 50 : 30)
  return {
    name: id(names, t.name ?? ''), from: id(junctions, find(e.from)), to: id(junctions, find(e.to)),
    lanes: laneCount(t), both: outer.some((o) => o.way === e.way && o.from === e.to && o.to === e.from) ? 1 : 0,
    speed: limit, rank: RANK[t.highway.replace('_link', '')],
    line: simplify(e.line, 0.25).flat().map((v) => Math.round(v * 10) / 10), next: next[i].filter((j) => index.has(j)).map((j) => index.get(j)!),
  }
})
const text = JSON.stringify({ source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/', names, links }) + '\n'
await writeFile(values.output, text)
console.log({ ways: ways.length, stretches: outer.length, blocked: open.filter((o) => !o).length, kept: links.length, junctions: junctions.length, bans: bans.length, banned,
  metres: Math.round(kept.reduce((n, i) => n + length(outer[i].line), 0)), bytes: text.length })
console.log('blocked:', [...new Set(outer.filter((_, i) => !open[i]).map((e) => e.tags.name))].join(', '))
