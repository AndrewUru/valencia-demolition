import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { Profile, tagged, type Knot } from '../src/geo/profile.ts'
import { dist, projection, type XY } from '../src/geo/projection.ts'
import { SLAB } from '../src/geo/river.ts'
import { packRoads, roadsFrom } from '../src/geo/roads.ts'
import { Underpasses, type BoreMap, type UnderpassMap } from '../src/geo/underpass.ts'
import { Network, Path } from '../src/traffic/network.ts'

/**
 * Roads that pass below the streets. Their course, lanes, direction, height limit and
 * where they are covered come from OpenStreetMap; the slope of their open ramps, from the
 * terrain model of the IGN. They are added at the end of the traffic network, so every
 * other stretch keeps its number and its geometry. Run it again after `import:roads`.
 */
const { values } = parseArgs({ options: {
  input: { type: 'string' }, terrain: { type: 'string' }, save: { type: 'string' }, retrieved: { type: 'string', default: new Date().toISOString().slice(0, 10) },
  roads: { type: 'string', default: 'src/geo/roads.json' }, output: { type: 'string', default: 'src/geo/underpasses.json' },
} })
/** Ways of OpenStreetMap in the direction of traffic. `to` cuts the last one at the junction where the network goes on. */
const PASSES: { id: string; name: string; bores: { ways: number[]; to?: number }[] }[] = [{
  id: 'grans-vies', name: 'Túnel de les Grans Vies', bores: [
    { ways: [1199528238, 211244251, 9863966, 693912715, 9863967] },
    { ways: [488462567, 693912714, 9863968, 9863965, 1121088263], to: 34366772 },
  ],
}]
/** Estimates: metres from the middle to each wall, and level of the road where it has a roof, which no terrain model can see. */
const HALF = 3.2, ROOFED = -5.5

type Element = { type: string; id: number; lat: number; lon: number; nodes?: number[]; tags?: Record<string, string> }
const ids = PASSES.flatMap((p) => p.bores.flatMap((b) => b.ways))
async function download(): Promise<string> {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:60];way(id:${ids.join()});out body;>;out skel qt;` }), headers: { 'User-Agent': 'osm-road-extract/1.0' }, signal: AbortSignal.timeout(90000),
  })
  if (!res.ok) throw Error('Overpass HTTP ' + res.status)
  const text = await res.text()
  if (values.save) await writeFile(values.save, text)
  return text
}
const elements: Element[] = JSON.parse(values.input ? await readFile(values.input, 'utf8') : await download()).elements
const arts = JSON.parse(await readFile('src/geo/arts.json', 'utf8')), { local, geo } = projection(arts.center), turn = (arts.axis * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn)
const place = (lon: number, lat: number): XY => { const [x, z] = local([lon, lat]); return [x * c + z * s, z * c - x * s] }
const nodes = new Map<number, XY>(), ways = new Map<number, Element>()
for (const e of elements) if (e.type === 'node') nodes.set(e.id, place(e.lon, e.lat)); else if (ids.includes(e.id)) ways.set(e.id, e)

/** ETRS89 / UTM 30N, the grid of the terrain model. */
function utm([x, z]: XY): XY {
  const [lon, lat] = geo([x * c - z * s, x * s + z * c]), r = Math.PI / 180, a = 6378137, e2 = 0.00669438002290, ep = e2 / (1 - e2), p = lat * r, sin = Math.sin(p), cos = Math.cos(p)
  const N = a / Math.sqrt(1 - e2 * sin * sin), t = Math.tan(p) ** 2, k = ep * cos * cos, A = (lon + 3) * r * cos
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p))
  return [500000 + 0.9996 * N * (A + ((1 - t + k) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * k - 58 * ep) * A ** 5) / 120),
    0.9996 * (M + N * Math.tan(p) * (A * A / 2 + ((5 - t + 9 * k + 4 * k * k) * A ** 4) / 24 + ((61 - 58 * t + t * t + 600 * k - 330 * ep) * A ** 6) / 720))]
}
const COVERAGE = 'Elevacion25830_2'
async function relief(points: XY[]) {
  const all = points.map(utm), low = [0, 1].map((k) => Math.floor(Math.min(...all.map((p) => p[k]))) - 40), high = [0, 1].map((k) => Math.ceil(Math.max(...all.map((p) => p[k]))) + 40)
  const url = `https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&CoverageID=${COVERAGE}&SUBSET=x(${low[0]},${high[0]})&SUBSET=y(${low[1]},${high[1]})&FORMAT=application/asc`
  const text = values.terrain ? await readFile(values.terrain, 'utf8') : await (await fetch(url, { signal: AbortSignal.timeout(90000) })).text()
  const lines = text.split(/\r?\n/), head: Record<string, number> = {}, rows: number[][] = []
  for (const l of lines.slice(lines.findIndex((v) => v.startsWith('ncols')))) {
    const v = l.trim().split(/\s+/)
    if (/^[a-z]/i.test(v[0])) head[v[0].toLowerCase()] = Number(v[1]); else if (v.length >= head.ncols) rows.push(v.map(Number))
  }
  if (!rows.length) throw Error('El modelo del terreno no ha respondido con datos')
  const dx = head.cellsize ?? head.dx, dy = head.cellsize ?? head.dy
  return { grid: [dx, dy], at: (p: XY) => { const [e, n] = utm(p); return rows[rows.length - 1 - Math.floor((n - head.yllcorner) / dy)]?.[Math.floor((e - head.xllcorner) / dx)] } }
}

const roads = JSON.parse(await readFile(values.roads, 'utf8')), base: number = roads.base ?? roadsFrom(JSON.stringify(roads)).length
const names: string[] = [...roads.names]
const raw = roadsFrom(JSON.stringify(roads)).slice(0, base).map((l) => ({ ...l, name: names.indexOf(l.name), speed: Math.round(l.speed * 3.6), next: l.next.filter((n) => n < base) }))
const round = (v: number, k = 100) => Math.round(v * k) / k

const map: UnderpassMap = {
  source: '© OpenStreetMap contributors', license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  terrain: `Rampas medidas en el MDT del IGN (${COVERAGE}), CC-BY 4.0 scne.es`, retrieved: values.retrieved, passes: [],
}
for (const pass of PASSES) {
  const bores: BoreMap[] = []
  for (const { ways: list, to } of pass.bores) {
    const line: XY[] = [], tunnel: [number, number][] = [], tags = list.map((id) => ways.get(id)!.tags!), chain: number[] = []
    let run = 0
    for (const id of list) {
      const way = ways.get(id)!, from = run
      for (const n of way.nodes!) {
        if (chain.at(-1) === n) continue
        if (n === way.nodes![0] && chain.length) throw Error(`La vía ${id} no continúa la anterior`)
        chain.push(n)
        const p = nodes.get(n)!
        if (line.length) run += dist(line.at(-1)!, p)
        line.push(p)
        if (n === to) break
      }
      if (tagged(way.tags!).tunnel) tunnel.push([from, run])
    }
    if (!tunnel.length || tunnel.some((t, i) => i > 0 && Math.abs(t[0] - tunnel[i - 1][1]) > 0.1)) throw Error('Se esperaba un solo tramo cubierto')
    const covered: [number, number] = [tunnel[0][0], tunnel.at(-1)![1]], path = new Path(line)
    // The street alongside is the zero of the game, so the ramps are measured from it.
    const ground = await relief(line), survey: Knot[] = []
    for (let d = 0; d < path.length; d += 5) {
      if (d > covered[0] - 4 && d < covered[1] + 4) continue
      const p = path.at(d), own = ground.at([p.x, p.z]), street = Math.max(...[-18, -15, -12, 12, 15, 18].map((w) => ground.at([p.x - p.dz * w, p.z + p.dx * w])).filter(Number.isFinite))
      if (Number.isFinite(own) && Number.isFinite(street)) survey.push([d, round(Math.min(0, own - street), 10)])
    }
    /** Where the ramp meets the street, so that a constant slope follows the terrain best. */
    const foot = (portal: number, side: -1 | 1) => {
      let best = Infinity, at = 0
      for (let run = 50; run < 180; run++) {
        const own = survey.filter(([d]) => (d - portal) * side > 0), off = own.reduce((n, [d, y]) => n + (Math.min(0, ROOFED * (1 - Math.abs(d - portal) / run)) - y) ** 2, 0)
        if (off < best) { best = off; at = portal + side * run }
      }
      return at
    }
    const knots: Knot[] = [[0, 0], [round(foot(covered[0], -1)), 0], [round(covered[0]), ROOFED], [round(covered[1]), ROOFED], [round(foot(covered[1], 1)), 0], [round(path.length), 0]]
    const profile = new Profile(knots), limits = tags.map((t) => tagged(t).clearance).filter((v) => v !== undefined)
    const error = Math.sqrt(survey.reduce((n, [d, y]) => n + (profile.y(d) - y) ** 2, 0) / survey.length)
    const lanes = Math.max(...list.filter((_, i) => tagged(tags[i]).tunnel || tags[i].incline).map((id) => tagged(ways.get(id)!.tags!).lanes ?? 0))
    if (lanes < 1) throw Error('Sin número de carriles en el mapa')
    if (limits.length && -SLAB - ROOFED < Math.min(...limits)) throw Error('El gálibo no llega al señalizado')
    // The network goes on where stretches of it start or end at the very same points.
    const [a, b] = [line[0], line.at(-1)!], ends = (l: (typeof raw)[number]) => l.line.at(-1)!, feed = raw.filter((l) => dist(ends(l), a) < 0.5), next = raw.filter((l) => dist(l.line[0], b) < 0.5)
    if (!feed.length || !next.length) throw Error('El paso no enlaza con la red')
    const speeds = tags.map((t) => Number(t.maxspeed)).filter(Boolean), link = raw.length
    const name = tags.map((t, i) => ({ n: t.name, l: i })).find((t) => t.n)!.n
    raw.push({ id: link, name: names.includes(name) ? names.indexOf(name) : names.push(name) - 1, from: feed[0].to, to: next[0].from, lanes, both: false, speed: speeds.length ? Math.min(...speeds) : 50, rank: 4, next: next.map((l) => l.id), line })
    for (const l of feed) l.next.push(link)
    const kept = survey.filter(([d]) => d % 10 === 0)
    bores.push({ link, ways: list, lanes, half: HALF, limit: limits.length ? Math.min(...limits) : undefined, line: line.map(([x, z]) => [round(x), round(z)]), knots, covered: [round(covered[0]), round(covered[1])], survey: kept })
    console.log({ link, lanes, feed: feed.map((l) => l.id), next: next.map((l) => l.id), length: Math.round(path.length), covered: covered.map(Math.round), knots, steepest: round(profile.steepest, 1000), error: round(error), grid: ground.grid.map((v) => round(v)) })
  }
  map.passes.push({ id: pass.id, name: pass.name, bores })
}
const packed = packRoads(raw), text = { ...roads, names, links: packed, base }
const links = new Underpasses(map).bind(roadsFrom(JSON.stringify(text)))
text.detail = new Network(links).detail()
await writeFile(values.output, JSON.stringify(map) + '\n')
await writeFile(values.roads, JSON.stringify(text) + '\n')
console.log({ base, links: raw.length })
