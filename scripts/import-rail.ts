import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { dist, pointDistance, projection, type XY } from '../src/geo/projection.ts'

/**
 * Railways of central València from OpenStreetMap, in the frame of the complex: tracks
 * with their gauge and level, platforms, ways into the metro and, for each line and
 * direction, the tracks it runs over and its stops.
 */
const { values } = parseArgs({ options: { input: { type: 'string' }, save: { type: 'string' }, output: { type: 'string', default: 'src/geo/rail.json' } } })
const BOX = '39.4470,-0.4060,39.4960,-0.3380'
const query = `[out:json][timeout:120][bbox:${BOX}];
(way["railway"~"^(rail|subway|light_rail|tram|platform)$"];node["railway"~"^(station|halt|stop|tram_stop|subway_entrance)$"];
relation["route"~"^(train|subway|light_rail|tram)$"];relation["railway"="platform"];)->.a;.a out body;node(r.a);out body;.a>;out skel qt;`
type Element = {
  type: string; id: number; lat: number; lon: number; nodes?: number[]
  tags?: Record<string, string>; members?: { type: string; ref: number; role: string }[]
}
async function download() {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'osm-rail-extract/1.0' }, signal: AbortSignal.timeout(150000),
  })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  const text = await res.text()
  if (values.save) await writeFile(values.save, text)
  return JSON.parse(text)
}
const elements: Element[] = (values.input ? JSON.parse(await readFile(values.input, 'utf8')) : await download()).elements
const arts = JSON.parse(await readFile('src/geo/arts.json', 'utf8')), { bounds } = JSON.parse(await readFile('src/geo/city.json', 'utf8'))
const { local } = projection(arts.center), turn = (arts.axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const nodes = new Map<number, XY>(), tags = new Map<number, Record<string, string>>(), ways = new Map<number, Element>()
for (const e of elements) {
  if (e.type === 'node') { nodes.set(e.id, place(e.lon, e.lat)); if (e.tags) tags.set(e.id, { ...tags.get(e.id), ...e.tags }) }
  if (e.type === 'way' && !ways.get(e.id)?.tags) ways.set(e.id, e)
}
const EDGE = 30, inside = ([x, z]: XY) => x > bounds.x0 + EDGE && x < bounds.x1 - EDGE && z > bounds.z0 + EDGE && z < bounds.z1 - EDGE
const r1 = (v: number) => Math.round(v * 10) / 10
const pack = (l: XY[]) => l.flatMap(([x, z]) => [r1(x), r1(z)])
function simplify(path: XY[], tolerance: number): XY[] {
  if (path.length < 3) return path
  let best = tolerance, pivot = -1
  for (let i = 1; i < path.length - 1; i++) { const d = pointDistance(path[i], path[0], path.at(-1)!); if (d > best) { best = d; pivot = i } }
  return pivot < 0 ? [path[0], path.at(-1)!] : [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)]
}

type Track = { id: number; kind: 'rail' | 'metro' | 'tram'; wide: boolean; level: number; ids: number[]; line: XY[] }
const tracks = new Map<number, Track>()
for (const w of ways.values()) {
  const t = w.tags
  if (!t || !['rail', 'subway', 'light_rail', 'tram'].includes(t.railway) || !w.nodes!.every((n) => nodes.has(n))) continue
  const level = t.tunnel === 'yes' ? Math.min(-1, Number(t.layer) || -1) : 0
  tracks.set(w.id, { id: w.id, kind: t.railway === 'rail' ? 'rail' : t.railway === 'subway' ? 'metro' : 'tram', wide: /1668/.test(t.gauge ?? ''), level, ids: w.nodes!, line: w.nodes!.map((n) => nodes.get(n)!) })
}

/** One route for each direction that the game runs. */
const LINES: [number, string, string, string, string][] = [
  // relation, system, line, destination, colour
  [6015646, 'cercanias', 'C-1', 'Gandia', '#5fb3e4'], [6016095, 'cercanias', 'C-1', 'València Nord', '#5fb3e4'],
  [254779, 'cercanias', 'C-2', 'Moixent', '#f0a92d'], [10090321, 'cercanias', 'C-2', 'València Nord', '#f0a92d'],
  [10090426, 'cercanias', 'C-3', 'Utiel', '#7b3f98'], [253334, 'cercanias', 'C-3', 'València Nord', '#7b3f98'],
  [254510, 'cercanias', 'C-5', 'Caudiel', '#2f9e4c'], [9846961, 'cercanias', 'C-5', 'València Nord', '#2f9e4c'],
  [2184632, 'cercanias', 'C-6', 'Castelló', '#1f4f9f'], [9812238, 'cercanias', 'C-6', 'València Nord', '#1f4f9f'],
  [1374671, 'ave', 'AVE', 'Madrid', '#7a1f63'], [11723981, 'ave', 'AVE', 'València Joaquín Sorolla', '#7a1f63'],
  [5622354, 'metro', 'L1', 'Bétera', '#f2b600'], [5622924, 'metro', 'L1', 'Castelló', '#f2b600'],
  [5622180, 'metro', 'L2', 'Llíria', '#d8458f'], [5625922, 'metro', 'L2', 'Torrent Avinguda', '#d8458f'],
  [5622355, 'metro', 'L3', 'Rafelbunyol', '#d3202e'], [5625981, 'metro', 'L3', 'Aeroport', '#d3202e'],
  [5622154, 'metro', 'L5', 'Marítim', '#00915a'], [5626066, 'metro', 'L5', 'Aeroport', '#00915a'],
  [5616613, 'metro', 'L7', 'Torrent Avinguda', '#ee7d1a'], [5626067, 'metro', 'L7', 'Marítim', '#ee7d1a'],
  [5626068, 'metro', 'L9', 'Riba-roja de Túria', '#b17b3c'], [5626069, 'metro', 'L9', 'Alboraia Peris Aragó', '#b17b3c'],
  [5620862, 'tram', 'L4', 'Dr. Lluch', '#1d4f9c'], [5620871, 'tram', 'L4', 'Mas del Rosari', '#1d4f9c'],
  [5621993, 'tram', 'L6', 'Marítim', '#8d80bd'], [5622028, 'tram', 'L6', 'Tossal del Rei', '#8d80bd'],
  [14166106, 'tram', 'L10', 'Natzaret', '#a4cf8b'], [14166107, 'tram', 'L10', 'Alacant', '#a4cf8b'],
]
type Run = { ways: number[]; ids: number[] }
/** Stretches of consecutive tracks inside the map, turned so that each one starts where the last one ends. */
function follow(rel: Element): Run[] {
  const list = rel.members!.filter((m) => m.type === 'way' && tracks.has(m.ref) && !/platform/.test(m.role)).map((m) => tracks.get(m.ref)!)
  const runs: Run[] = []
  let run: Run | undefined
  const ends = (t: Track) => [t.ids[0], t.ids.at(-1)!]
  list.forEach((t, i) => {
    const last = run?.ids.at(-1)
    if (run && ends(t).includes(last!)) { run.ways.push(t.id); run.ids.push(...(t.ids[0] === last ? t.ids : [...t.ids].reverse()).slice(1)); return }
    const next = list[i + 1], ahead = !next || ends(next).includes(t.ids.at(-1)!)
    run = { ways: [t.id], ids: ahead ? [...t.ids] : [...t.ids].reverse() }
    runs.push(run)
  })
  const cut = runs.flatMap((r) => {
    const out: Run[] = []
    let now: number[] = []
    for (const id of r.ids) if (inside(nodes.get(id)!)) now.push(id)
      else { if (now.length > 1) out.push({ ways: r.ways, ids: now }); now = [] }
    if (now.length > 1) out.push({ ways: r.ways, ids: now })
    return out
  })
  const long = (r: Run) => r.ids.reduce((n, id, i) => (i ? n + dist(nodes.get(id)!, nodes.get(r.ids[i - 1])!) : 0), 0)
  return cut.filter((r) => long(r) > 900)
}
const label = (name: string) => name.replace(/ - .*Manuel Broseta| Manuel Broseta/, '').replace(/^València - (Estació del )?Nord$/, 'València Nord').replace('València - Sant Isidre', 'Sant Isidre').replace('València - Cabanyal', 'Cabanyal')
  .replace('València Joaquín Sorolla', 'Joaquín Sorolla').replace('València Nord', 'Estació del Nord').replace(/^la /, 'La ').replace(' - Justícia', '')
const signs = [...tags].filter(([, t]) => ['station', 'halt', 'tram_stop', 'stop'].includes(t.railway) && t.name).map(([id, t]) => ({ name: t.name, at: nodes.get(id)! }))
/** Some stopping points have no name of their own: take that of the nearest station. */
const named = (p: XY) => { const n = signs.reduce((a, b) => (dist(b.at, p) < dist(a.at, p) ? b : a)); return dist(n.at, p) < 250 ? n.name : '?' }
/** A tunnel belongs to the track between two nodes; both ends of a piece share it. */
const pieceOf = new Map<string, Track>()
for (const t of tracks.values()) for (let i = 1; i < t.ids.length; i++) pieceOf.set([t.ids[i - 1], t.ids[i]].sort((a, b) => a - b).join(), t)
const used = new Set<number>()
/** Metres along the mapped way itself, so that lines sharing a track agree on every point of it. */
const along = (t: Track, id: number, side: number) => {
  const i = side > 0 ? t.ids.lastIndexOf(id) : t.ids.indexOf(id)
  let s = 0
  for (let k = 1; k <= i; k++) s += dist(nodes.get(t.ids[k])!, nodes.get(t.ids[k - 1])!)
  return r1(s)
}
const lines = LINES.flatMap(([id, system, ref, to, color]) => {
  const rel = elements.find((e) => e.type === 'relation' && e.id === id)
  if (!rel) throw Error('Missing line ' + ref)
  return follow(rel).flatMap((run) => {
  const points = run.ids.map((n) => nodes.get(n)!), at = [0]
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + dist(points[i], points[i - 1]))
  const pieces: { track: Track; from: number; to: number; same: boolean }[] = []
  for (let i = 1; i < run.ids.length; i++) {
    const t = pieceOf.get([run.ids[i - 1], run.ids[i]].sort((a, b) => a - b).join())!, last = pieces.at(-1)
    used.add(t.id)
    if (last?.track === t) last.to = i
    else pieces.push({ track: t, from: i - 1, to: i, same: t.ids.indexOf(run.ids[i]) > t.ids.indexOf(run.ids[i - 1]) })
  }
  const stops = rel.members!.filter((m) => m.type === 'node' && nodes.has(m.ref) && /stop/.test(m.role) && inside(nodes.get(m.ref)!)).flatMap((m) => {
    const p = nodes.get(m.ref)!
    let best = 0
    points.forEach((q, i) => { if (dist(p, q) < dist(p, points[best])) best = i })
    return dist(p, points[best]) < 40 ? [{ name: label(tags.get(m.ref)?.name ?? named(p)), s: r1(at[best]) }] : []
  }).sort((a, b) => a.s - b.s)
  // Some lines leave the map and come back; a stretch without stops is of no use.
  if (!stops.length) return []
  console.log(ref.padEnd(4), to.padEnd(22), Math.round(at.at(-1)!), 'm', pieces.length, 'vías', stops.map((v) => v.name + '@' + Math.round(v.s)).join(' '))
  return { system, ref, to, color, points: pack(points), pieces: pieces.flatMap((p) => [p.track.id, along(p.track, run.ids[p.from], p.same ? -1 : 1), along(p.track, run.ids[p.to], p.same ? 1 : -1), p.same ? 1 : 0, p.track.level]), stops }
  })
})

/** Closed outlines, or a strip 3 m wide where only the middle line was mapped. */
const platforms = [...ways.values()].filter((w) => w.tags?.railway === 'platform' && w.nodes!.every((n) => nodes.has(n))).flatMap((w) => {
  const l = w.nodes!.map((n) => nodes.get(n)!), closed = w.nodes![0] === w.nodes!.at(-1)
  if (!l.some(inside) || Number(w.tags!.layer) < 0 || w.tags!.tunnel === 'yes' || w.tags!.location === 'underground') return []
  return [{ closed, line: pack(simplify(closed ? l.slice(0, -1) : l, 0.2)) }]
})
const entrances = [...tags].filter(([id, t]) => t.railway === 'subway_entrance' && inside(nodes.get(id)!)).map(([id]) => nodes.get(id)!.map(r1))
const stations = new Map<string, XY[]>()
for (const [id, t] of tags) if (['station', 'halt', 'tram_stop'].includes(t.railway) && t.name && inside(nodes.get(id)!)) stations.set(label(t.name), [...(stations.get(label(t.name)) ?? []), nodes.get(id)!])
const out = {
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  tracks: [...tracks.values()].filter((t) => t.line.some(inside)).map((t) => ({ kind: t.kind, wide: t.wide ? 1 : 0, level: t.level, line: pack(t.level ? simplify(t.line, 0.5) : simplify(t.line, 0.08)) })),
  lines, platforms, entrances,
}
const text = JSON.stringify(out) + '\n'
await writeFile(values.output, text)
console.log({ tracks: out.tracks.length, lines: lines.length, platforms: platforms.length, entrances: entrances.length, stations: stations.size, bytes: text.length })
