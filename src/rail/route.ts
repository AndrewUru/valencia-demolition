import { clamp } from '../config.ts'
import type { XY } from '../geo/projection.ts'
import type { RailLine, System } from '../geo/rail.ts'
import { Path } from '../traffic/network.ts'

/**
 * Rolling stock. Published lengths: Civia 465, 98 m in five cars; FGV series 4300,
 * 60.5 m in four; the 200 m of a single high-speed set. Speeds are those of an urban
 * approach and, like the headways in seconds, belong to the game and not to a timetable.
 */
export type Stock = { cars: number; car: number; width: number; height: number; speed: number; accel: number; brake: number; dwell: number; headway: number; name: string }
export const STOCK: Record<System, Stock> = {
  cercanias: { cars: 5, car: 19.6, width: 2.94, height: 4.2, speed: 22, accel: 0.9, brake: 0.9, dwell: 32, headway: 240, name: 'Cercanías' },
  ave: { cars: 8, car: 25, width: 2.95, height: 3.9, speed: 28, accel: 0.5, brake: 0.7, dwell: 60, headway: 420, name: 'AVE' },
  metro: { cars: 4, car: 15.1, width: 2.55, height: 3.7, speed: 17, accel: 1, brake: 1, dwell: 18, headway: 300, name: 'Metro' },
  tram: { cars: 5, car: 6.5, width: 2.4, height: 3.4, speed: 12, accel: 1, brake: 1.2, dwell: 16, headway: 300, name: 'Tranvía' },
}
export const lengthOf = (s: System) => STOCK[s].cars * STOCK[s].car
/** Depth of the tunnels at each mapped level, and metres of covered ramp in which a train disappears from the street. */
export const DEEP = [0, 11, 17, 23], MOUTH = 36
/** Something that only one train may hold: a stretch of track, a junction, or a run of single track. */
export type Hold = { key: string; s0: number; s1: number; lo: number; hi: number; zone: boolean }
export type Stop = { name: string; s: number }

export class Route {
  readonly id: number
  readonly system: System
  readonly ref: string
  readonly to: string
  readonly color: string
  readonly stock: Stock
  readonly length: number
  readonly path: Path
  /** Where the front of the train halts at each station. */
  readonly stops: Stop[]
  /** Stretches underground: beginning, end, and whether each one is a real portal. */
  readonly under: { s0: number; s1: number; in: boolean; out: boolean }[] = []
  readonly levels: { s0: number; s1: number; deep: number }[] = []
  readonly holds: Hold[] = []
  readonly ways: { way: number; s: number; from: number; to: number }[] = []
  readonly starts: boolean
  readonly ends: boolean
  constructor(id: number, line: RailLine) {
    this.id = id
    this.system = line.system; this.ref = line.ref; this.to = line.to; this.color = line.color
    this.stock = STOCK[line.system]
    this.length = this.stock.cars * this.stock.car
    this.path = new Path(line.points)
    const total = this.path.length, first = line.stops[0], last = line.stops.at(-1)
    this.starts = !!first && first.s < 165
    this.ends = !!last && total - last.s < 165
    this.stops = line.stops.map(({ name, s }) => ({ name, s: clamp(s + this.length / 2, this.length + 1, total - 1) }))
    let s = 0
    for (const p of line.pieces) {
      const d = Math.abs(p.to - p.from), end = Math.min(total, s + d)
      this.ways.push({ way: p.way, s, from: p.from, to: p.to })
      this.holds.push({ key: 'w' + p.way, s0: s, s1: end, lo: Math.min(p.from, p.to), hi: Math.max(p.from, p.to), zone: false })
      const deep = DEEP[clamp(-p.level, 0, 3)], flat = this.levels.at(-1)
      if (flat?.deep === deep) flat.s1 = end
      else this.levels.push({ s0: s, s1: end, deep })
      if (p.level < 0) {
        const u = this.under.at(-1)
        if (u && s - u.s1 < 1) u.s1 = end
        else this.under.push({ s0: s, s1: end, in: s > 1, out: true })
      }
      s += d
    }
    const tail = this.under.at(-1)
    if (tail && tail.s1 > total - 1) tail.out = false
  }
  /** Height of the rails: level with the streets, or down a covered ramp. */
  y(s: number) {
    if (!this.under.length) return 0
    let deep = Infinity
    for (const l of this.levels) {
      const d = Math.max(l.s0 - s, 0, s - l.s1)
      // Steep only under the cover of the portal; one in twenty beyond it.
      deep = Math.min(deep, l.deep || d < MOUTH ? l.deep + d * (l.deep ? 0.05 : 5.2 / MOUTH) : 5.2 + (d - MOUTH) * 0.05)
    }
    return -deep
  }
  /** Distances at which the route passes a point of a mapped way. */
  where(way: number, at: number) {
    return this.ways.filter((w) => w.way === way && at >= Math.min(w.from, w.to) && at <= Math.max(w.from, w.to)).map((w) => w.s + Math.abs(at - w.from))
  }
}
const spot = ([x, z]: XY) => Math.round(x * 5) + ',' + Math.round(z * 5)
/** Work out the junctions and the runs of track that are used both ways. Returns which routes oppose each other in each run. */
export function interlock(routes: Route[], lines: RailLine[]) {
  const sense = new Map<number, number>(), parent = new Map<number, number>()
  const root = (w: number): number => { const p = parent.get(w)!; if (p === w) return w; const r = root(p); parent.set(w, r); return r }
  for (const l of lines) for (const p of l.pieces) sense.set(p.way, (sense.get(p.way) ?? 0) | (p.same ? 1 : 2))
  for (const [w, v] of sense) if (v === 3) parent.set(w, w)
  for (const l of lines) l.pieces.forEach((p, i) => { const q = l.pieces[i - 1]; if (q && parent.has(p.way) && parent.has(q.way)) parent.set(root(p.way), root(q.way)) })
  const against = new Set<string>()
  routes.forEach((r, i) => {
    const own = new Map<number, boolean>(lines[i].pieces.map((p) => [p.way, p.same]))
    routes.forEach((o, j) => { if (i !== j) for (const p of lines[j].pieces) if (parent.has(p.way) && own.has(p.way) && own.get(p.way) !== p.same) against.add(`${root(p.way)}:${r.id}:${o.id}`) })
    let s = 0
    let run: Hold | undefined
    for (const p of lines[i].pieces) {
      const d = Math.abs(p.to - p.from), key = parent.has(p.way) ? 'z' + root(p.way) : ''
      if (key && run?.key === key) run.s1 = s + d
      else { run = key ? { key, s0: s, s1: s + d, lo: 0, hi: 0, zone: true } : undefined; if (run) r.holds.push(run) }
      s += d
    }
  })
  // Points where mapped ways of the lines meet without being the same way.
  const meets = new Map<string, Set<number>>()
  const each = (r: Route, visit: (key: string, s: number, way: number) => void) => {
    let s = 0, k = 0
    const { points } = r.path
    points.forEach((p, i) => {
      if (i) s += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1])
      while (k < r.ways.length - 1 && s > r.ways[k + 1].s + 0.3) k++
      visit(spot(p), s, r.ways[k].way)
      if (k < r.ways.length - 1 && Math.abs(s - r.ways[k + 1].s) < 0.3) visit(spot(p), s, r.ways[k + 1].way)
    })
  }
  for (const r of routes) each(r, (key, _, way) => { const m = meets.get(key); if (m) m.add(way); else meets.set(key, new Set([way])) })
  // Tracks that cross at street level without a common point on the map.
  const cells = new Map<string, { way: number; a: XY; b: XY }[]>(), known = new Set<string>(), crossed: [number, number, XY][] = []
  for (const r of routes) each(r, (() => {
    let last: { p: XY; way: number; s: number } | undefined
    return (_: string, s: number, way: number) => {
      const q = r.path.at(s), p: XY = [q.x, q.z], a = last
      last = { p, way, s }
      if (!a || s - a.s < 0.01 || r.y((s + a.s) / 2) < -4) return
      const key = way + ':' + [spot(a.p), spot(p)].sort().join()
      if (known.has(key)) return
      known.add(key)
      const near = new Set<{ way: number; a: XY; b: XY }>(), mine = { way, a: a.p, b: p }
      for (let x = Math.floor(Math.min(p[0], a.p[0]) / 60); x <= Math.floor(Math.max(p[0], a.p[0]) / 60); x++) for (let z = Math.floor(Math.min(p[1], a.p[1]) / 60); z <= Math.floor(Math.max(p[1], a.p[1]) / 60); z++) {
        const k = x + ',' + z, list = cells.get(k)
        if (list) { for (const o of list) near.add(o); list.push(mine) } else cells.set(k, [mine])
      }
      for (const o of near) {
        const ex = p[0] - a.p[0], ez = p[1] - a.p[1], fx = o.b[0] - o.a[0], fz = o.b[1] - o.a[1], det = ex * fz - ez * fx
        if (o.way === way || Math.abs(det) < 1e-6 || [o.a, o.b].some((v) => spot(v) === spot(p) || spot(v) === spot(a.p))) continue
        const t = ((o.a[0] - a.p[0]) * fz - (o.a[1] - a.p[1]) * fx) / det, u = ((o.a[0] - a.p[0]) * ez - (o.a[1] - a.p[1]) * ex) / det
        if (t > 0 && t < 1 && u > 0 && u < 1) crossed.push([way, o.way, [a.p[0] + ex * t, a.p[1] + ez * t]])
      }
    }
  })())
  for (const [a, b, p] of crossed) for (const r of routes) {
    if (!r.ways.some((w) => w.way === a || w.way === b)) continue
    const n = r.path.near(...p)
    if (n.d < 0.3) r.holds.push({ key: 'nx' + spot(p), s0: n.s, s1: n.s, lo: 0, hi: 0, zone: false })
  }
  for (const r of routes) {
    const had = new Set<string>()
    each(r, (key, s) => { if (meets.get(key)!.size > 2 && !had.has(key)) { had.add(key); r.holds.push({ key: 'n' + key, s0: s, s1: s, lo: 0, hi: 0, zone: false }) } })
    r.holds.sort((a, b) => a.s0 - b.s0)
  }
  return against
}
