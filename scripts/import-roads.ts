import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import R from '@dimforge/rapier3d-compat'
import { cityFrom, solids } from '../src/geo/city.ts'
import { complexFrom } from '../src/geo/complex.ts'
import { dist, mix, pointDistance, projection, type XY } from '../src/geo/projection.ts'
import { packRoads, roadsFrom } from '../src/geo/roads.ts'
import { toLocal } from '../src/mission/frame.ts'
import { World } from '../src/mission/world.ts'
import { Network } from '../src/traffic/network.ts'
import { Town } from '../src/physics/town.ts'
import { assembleRoads } from './road-network.ts'

/**
 * Driving network of the city: one record for each direction of
 * each stretch between junctions, with its lanes and the stretches that may follow.
 * One-way streets, lane counts, speeds and turn bans come from OpenStreetMap.
 */
const { values } = parseArgs({
  options: {
    input: { type: 'string' }, save: { type: 'string' }, output: { type: 'string', default: 'src/geo/roads.json' },
  },
})
const BOX = '39.4470,-0.4060,39.4960,-0.3380'
const arts = JSON.parse(await readFile('src/geo/arts.json', 'utf8'))
const { local } = projection(arts.center), turn = (arts.axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const read = (name: string) => readFile('src/geo/' + name, 'utf8')
const city = cityFrom(await read('city.json')), town = new Town({ bounds: city.bounds, blocks: [...city.blocks, ...solids(complexFrom(await read('arts.json')))] })
await R.init()
const world = new World(town)
const EDGE = 60, inZone = ([x, z]: XY) => x > city.bounds.x0 + EDGE && x < city.bounds.x1 - EDGE && z > city.bounds.z0 + EDGE && z < city.bounds.z1 - EDGE

type Element = {
  type: string; id: number; lat: number; lon: number; nodes?: number[]
  tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[]
}
async function download() {
  const query = `[out:json][timeout:120][bbox:${BOX}];
(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"];relation["type"="restriction"];);out body;way._;>;out skel qt;`
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }),
    headers: { 'User-Agent': 'osm-road-extract/1.0' }, signal: AbortSignal.timeout(150000),
  })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  const text = await res.text()
  if (values.save) await writeFile(values.save, text)
  return JSON.parse(text)
}
const elements: Element[] = (values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()).elements
const nodes = new Map<number, XY>()
for (const e of elements) if (e.type === 'node') nodes.set(e.id, place(e.lon, e.lat))

const RANK: Record<string, number> = { motorway: 4, trunk: 4, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1 }
const LANES: Record<string, number> = { motorway: 3, trunk: 3, primary: 3, secondary: 2, tertiary: 2 }
const closed = (t: Record<string, string>) => {
  const allowed = t.motorcar ?? t.motor_vehicle ?? t.access
  return t.tunnel === 'yes' || t.area === 'yes' || Number(t.layer) < 0 || ['no', 'private', 'permit', 'psv'].includes(allowed)
}
const ways = elements.filter((e) => e.type === 'way' && e.tags?.highway && !closed(e.tags) && e.nodes!.every((n) => nodes.has(n)))

// The ground is flat, so streets that cross at different levels become plain crossings, without turns.
let crossings = 0
{
  type Segment = { way: Element; i: number; a: XY; b: XY }
  const cells = new Map<string, Segment[]>(), cuts = new Map<Element, { i: number; t: number; node: number }[]>(), done = new Set<string>()
  for (const way of ways) for (let i = 1; i < way.nodes!.length; i++) {
    const a = nodes.get(way.nodes![i - 1])!, b = nodes.get(way.nodes![i])!, seg = { way, i, a, b }
    for (let u = Math.floor(Math.min(a[0], b[0]) / 50); u <= Math.floor(Math.max(a[0], b[0]) / 50); u++)
      for (let v = Math.floor(Math.min(a[1], b[1]) / 50); v <= Math.floor(Math.max(a[1], b[1]) / 50); v++) cells.set(u + ',' + v, [...(cells.get(u + ',' + v) ?? []), seg])
  }
  for (const list of cells.values()) list.forEach((p, k) => {
    for (const q of list.slice(k + 1)) {
      const ends = [p.way.nodes![p.i - 1], p.way.nodes![p.i]], key = [p.way.id, p.i, q.way.id, q.i].join()
      if (p.way === q.way || done.has(key) || ends.includes(q.way.nodes![q.i - 1]) || ends.includes(q.way.nodes![q.i])) continue
      done.add(key)
      const px = p.b[0] - p.a[0], pz = p.b[1] - p.a[1], qx = q.b[0] - q.a[0], qz = q.b[1] - q.a[1], det = px * qz - pz * qx
      if (Math.abs(det) < 1e-6) continue
      const t = ((q.a[0] - p.a[0]) * qz - (q.a[1] - p.a[1]) * qx) / det, u = ((q.a[0] - p.a[0]) * pz - (q.a[1] - p.a[1]) * px) / det
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
      const node = -++crossings
      nodes.set(node, mix(p.a, p.b, t))
      cuts.set(p.way, [...(cuts.get(p.way) ?? []), { i: p.i, t, node }])
      cuts.set(q.way, [...(cuts.get(q.way) ?? []), { i: q.i, t: u, node }])
    }
  })
  for (const [way, list] of cuts) for (const cut of list.sort((a, b) => b.i - a.i || b.t - a.t)) way.nodes!.splice(cut.i, 0, cut.node)
}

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
  if (a.to < 0 && b.way !== a.way) return false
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
  return [...found].filter((b) => b !== a && !(b.to === a.from && b.way === a.way) && Math.abs(bend(a, b)) < 2.5).map((b) => outer.indexOf(b))
})

const laneCount = (t: Record<string, string>) => Number(t.lanes) || (t.highway.endsWith('_link') ? 1 : LANES[t.highway] ?? (t.oneway === 'yes' ? 1 : 2))
/** A street mapped through an archway or too close to a wall is no use to cars. */
const monument = (x: number, z: number) => world.places.some((p, i) => {
  if (world.distance(i, x, z) > 3) return false
  const [u, v] = toLocal(p, x, z), sim = world.sims[i]
  return sim.touches({ x: u, y: 1.2, z: v }, 1.2) || 2.2 - sim.cast({ x: u, y: 2.2, z: v }, { x: 0, y: -1, z: 0 }, 2.2)! > 0.35
})
const twoWay = (e: Edge) => outer.some((o) => o.way === e.way && o.from === e.to && o.to === e.from)
let ruined = 0
const clear = (e: Edge) => {
  const n = laneCount(e.tags), own = twoWay(e) ? Math.max(1, Math.floor(n / 2)) : n
  for (let k = n - own; k < n; k++) {
    const by = n === 1 ? 0 : (k + 0.5 - n / 2) * 3.3
    for (let i = 1; i < e.line.length; i++) {
      const [a, b] = [e.line[i - 1], e.line[i]], l = dist(a, b) || 1, steps = Math.ceil(l / 2)
      for (let q = 0; q <= steps; q++) {
        const [x, z] = mix(a, b, q / steps), u = x - ((b[1] - a[1]) / l) * by, v = z + ((b[0] - a[0]) / l) * by
        if (town.push(u, v, 1)) return false
        if (monument(u, v)) { ruined++; return false }
      }
    }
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
function simplify(path: XY[], tolerance: number): XY[] {
  let best = tolerance, pivot = -1
  for (let i = 1; i < path.length - 1; i++) { const d = pointDistance(path[i], path[0], path.at(-1)!); if (d > best) { best = d; pivot = i } }
  return pivot < 0 ? [path[0], path.at(-1)!] : [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)]
}
const names: string[] = [], junctions: number[] = []
const id = <V>(list: V[], v: V) => { const at = list.indexOf(v); return at < 0 ? list.push(v) - 1 : at }
function build() {
  const kept = [...component()].sort((a, b) => a - b), index = new Map(kept.map((i, k) => [i, k]))
  const links = kept.map((i) => {
    const e = outer[i], t = e.tags, limit = Number(t.maxspeed) || (RANK[t.highway.replace('_link', '')] > 2 ? 50 : 30)
    return {
      name: id(names, t.name ?? ''), from: id(junctions, find(e.from)), to: id(junctions, find(e.to)),
      lanes: laneCount(t), both: twoWay(e),
      speed: limit, rank: RANK[t.highway.replace('_link', '')],
      line: simplify(e.line, 0.25), next: next[i].filter((j) => index.has(j)).map((j) => index.get(j)!),
    }
  })
  return { kept, links }
}
let { kept, links } = build(), against = 0, cramped = 0
// Turns that cut a corner of a building are not allowed. Two carriageways drawn over each other in opposite directions: only the main one stays.
for (;;) {
  const net = new Network(roadsFrom(JSON.stringify({ names, links: packRoads(links) }))), out = new Set<number>()
  for (const a of net.lanes) for (const b of a.over) {
    let facing = 0
    for (let q = 2; q < a.path.length - 2; q++) { const p = a.path.at(q), n = b.path.near(p.x, p.z), o = b.path.at(n.s); if (n.d < 2 && n.s > 1 && n.s < b.path.length - 1 && p.dx * o.dx + p.dz * o.dz < -0.5) facing++ }
    if (facing < 3) continue
    const [x, y] = [a.link, b.link], worse = x.rank !== y.rank ? (x.rank < y.rank ? x : y) : a.path.length < b.path.length ? x : y
    out.add(kept[worse.id])
  }
  let tight = 0
  for (const t of net.turns) for (let q = 0; q < t.path.length; q++) {
    const p = t.path.at(q)
    if (!town.push(p.x, p.z, 0.9)) continue
    const a = kept[t.from.link.id], b = kept[t.to.link.id]
    next[a] = next[a].filter((j) => j !== b)
    tight++
    break
  }
  cramped += tight
  if (!out.size && !tight) break
  against += out.size
  out.forEach((i) => { open[i] = false })
  ;({ kept, links } = build())
}
// Join the checked-in profiles before writing anything, even for an offline --input.
const roads = assembleRoads({
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/', names, links: packRoads(links),
}, JSON.parse(await read('underpasses.json')))
const text = JSON.stringify(roads) + '\n'
await writeFile(values.output, text)
console.log({ ways: ways.length, crossings, stretches: outer.length, blocked: open.filter((o) => !o).length, ruined, against, cramped, kept: links.length, junctions: junctions.length, bans: bans.length, banned,
  metres: Math.round(kept.reduce((n, i) => n + length(outer[i].line), 0)), bytes: text.length })
const lost = new Map<string, number>()
outer.forEach((e, i) => { if (!open[i]) lost.set(e.tags.name ?? '—', (lost.get(e.tags.name ?? '—') ?? 0) + 1) })
console.log('blocked:', [...lost].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${n} ${k}`).join(', '))
