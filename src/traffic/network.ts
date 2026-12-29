import { clamp } from '../config.ts'
import { dist, mix, pointDistance, type XY } from '../geo/projection.ts'
import type { Link } from '../geo/roads.ts'

/** Polyline measured in metres, with the speed that its bends allow. */
export class Path {
  readonly points: XY[]
  readonly length: number
  /** Distances at which a bend asks for less speed. */
  readonly slow: { s: number; v: number }[] = []
  private run: number[] = [0]
  constructor(points: XY[]) {
    this.points = points
    for (let i = 1; i < points.length; i++) this.run.push(this.run[i - 1] + dist(points[i], points[i - 1]))
    this.length = this.run.at(-1)!
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
      const u = Math.atan2(b[1] - a[1], b[0] - a[0]), w = Math.atan2(c[1] - b[1], c[0] - b[0]), turn = Math.abs(wrap(w - u))
      if (turn < 0.04) continue
      const radius = Math.min(24, this.run[i + 1] - this.run[i - 1]) / 2 / turn
      const v = Math.max(3.2, Math.sqrt(2.6 * radius))
      if (v < 15) this.slow.push({ s: this.run[i], v })
    }
  }
  /** Position and direction. Beyond the ends it carries on straight. */
  at(s: number): { x: number; z: number; dx: number; dz: number } {
    let lo = 0, hi = this.points.length - 2
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.run[m] <= s) lo = m; else hi = m - 1 }
    const a = this.points[lo], b = this.points[lo + 1], l = this.run[lo + 1] - this.run[lo] || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, t = s - this.run[lo]
    return { x: a[0] + dx * t, z: a[1] + dz * t, dx, dz }
  }
  cut(from: number, to: number) {
    const a = this.at(from), b = this.at(to)
    return [[a.x, a.z], ...this.points.filter((_, i) => this.run[i] > from + 0.05 && this.run[i] < to - 0.05), [b.x, b.z]] as XY[]
  }
  /** Distance along the path of the closest point, and how far away it is. */
  near(x: number, z: number) {
    let best = Infinity, s = 0
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1], b = this.points[i], d = pointDistance([x, z], a, b)
      if (d >= best) continue
      best = d
      const l = this.run[i] - this.run[i - 1] || 1
      s = this.run[i - 1] + clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l, 0, l)
    }
    return { s, d: best }
  }
}
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export type Lane = {
  id: number; link: Link; k: number; path: Path; out: Turn[]; into: Turn[]; beside: Lane[]
  /** How long before its end cars have to wait to leave the way of others free. */
  stop: number
  /** Lanes of other streets that run partly over this one, as mapped carriageways do once they are given a width. */
  over: Lane[] }
/** Way through a junction from one lane to another. */
export type Turn = { id: number; from: Lane; to: Lane; path: Path; angle: number; crosses: Turn[] }
export type Track = Lane | Turn
export const isTurn = (t: Track): t is Turn => 'crosses' in t

/** Parallel line to the right, which is where traffic goes in Spain. */
function offset(line: XY[], by: number): XY[] {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = dist(a, b) || 1
    return [p[0] - ((b[1] - a[1]) / l) * by, p[1] + ((b[0] - a[0]) / l) * by]
  })
}
function curve(a: Path, b: Path): XY[] {
  const p = a.at(a.length), q = b.at(0), k = Math.hypot(q.x - p.x, q.z - p.z) * 0.4, n = 10
  return Array.from({ length: n + 1 }, (_, i): XY => {
    const t = i / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return [w[0] * p.x + w[1] * (p.x + p.dx * k) + w[2] * (q.x - q.dx * k) + w[3] * q.x, w[0] * p.z + w[1] * (p.z + p.dz * k) + w[2] * (q.z - q.dz * k) + w[3] * q.z]
  })
}
const direction = (l: Link, end: boolean) => { const p = l.line, [a, b] = end ? [p.at(-2)!, p.at(-1)!] : [p[0], p[1]]; return Math.atan2(b[1] - a[1], b[0] - a[0]) }
/** The same width that the streets are drawn with. */
const widthOf = (l: Link) => l.lanes * 3.3 + 1

/** Lanes, junctions and routes of the streets open to traffic. */
export class Network {
  readonly links: Link[]
  readonly lanes: Lane[] = []
  readonly turns: Turn[] = []
  /** Middle of the lanes of each link, already cut at the junctions. */
  readonly middles: Path[] = []
  readonly of: Lane[][] = []
  constructor(links: Link[]) {
    this.links = links
    const touching = new Map<number, Link[]>()
    for (const l of links) for (const j of [l.from, l.to]) touching.set(j, [...(touching.get(j) ?? []), l])
    /** How far from its end a street has to stop to leave the junction free. */
    const back = (l: Link, end: boolean) => {
      const mine = direction(l, end)
      let r = 0.5
      for (const o of touching.get(end ? l.to : l.from)!) {
        if (o === l || (o.from === l.to && o.to === l.from)) continue
        const last = (end ? l.to : l.from) === o.to, bend = direction(o, last) - mine, sine = Math.abs(Math.sin(bend))
        // Streets that carry on straight need no room; those that converge at a sharp angle need plenty.
        const converge = Math.cos(bend) > 0 === (last === end)
        if (sine > 0.3 || (converge && sine > 0.03)) r = Math.max(r, widthOf(o) / 2 / sine + 1.2)
      }
      return Math.min(r, 14, new Path(l.line).length * 0.4)
    }
    for (const l of links) {
      const own = l.both ? Math.max(1, Math.floor(l.lanes / 2)) : l.lanes, cut = (by: number) => {
        const p = new Path(offset(l.line, by))
        // Between two close junctions there is always something left of the street.
        const a = back(l, false), b = back(l, true), k = Math.min(1, Math.max(0.5, p.length - 5) / (a + b))
        return new Path(p.cut(a * k, p.length - b * k))
      }
      const place = (k: number) => (l.lanes - own + k + 0.5) * 3.3 - (l.lanes * 3.3) / 2
      const list = Array.from({ length: own }, (_, k): Lane => ({ id: this.lanes.length + k, link: l, k, path: cut(l.lanes === 1 && l.both ? 0 : place(k)), out: [], into: [], beside: [], stop: 0, over: [] }))
      list.forEach((a, k) => { a.beside = [list[k - 1], list[k + 1]].filter(Boolean) })
      this.lanes.push(...list)
      this.of.push(list)
      this.middles.push(cut(place((own - 1) / 2)))
    }
    for (const l of links) {
      const mine = this.of[l.id]
      const ways = l.next.map((id) => ({ id, angle: wrap(direction(links[id], false) - direction(l, true)) })).sort((a, b) => a.angle - b.angle)
      if (!ways.length) continue
      const main = ways.reduce((a, b) => (Math.abs(b.angle) < Math.abs(a.angle) ? b : a))
      for (const lane of mine) {
        // Left turns leave from the left lane and right turns from the right one.
        const mineToo = ways.filter((w, i) => w === main || (i < ways.indexOf(main) ? lane.k === 0 : lane.k === mine.length - 1))
        for (const w of mineToo) {
          const there = this.of[w.id], k = w === main ? Math.round((lane.k / Math.max(1, mine.length - 1)) * (there.length - 1)) : w.angle < main.angle ? 0 : there.length - 1
          const to = there[mine.length === 1 && w === main ? there.length - 1 : k]
          const turn: Turn = { id: 0, from: lane, to, path: new Path(curve(lane.path, to.path)), angle: w.angle, crosses: [] }
          lane.out.push(turn)
          to.into.push(turn)
          this.turns.push(turn)
        }
      }
    }
    this.turns.forEach((t, i) => { t.id = this.lanes.length + i })
    // By geometry, since neighbouring junctions also get in each other's way.
    this.turns.forEach((a, i) => {
      for (const b of this.turns.slice(i + 1))
        if (a.from !== b.from && a.to.link !== b.from.link && b.to.link !== a.from.link && meet(a.path, b.path)) { a.crosses.push(b); b.crosses.push(a) }
    })
    this.overlaps()
    for (const lane of this.lanes) {
      const end = lane.path.at(lane.path.length)
      const others = this.turns.filter((t) => t.from.link !== lane.link && t.to.link !== lane.link && Math.hypot(t.path.points[5][0] - end.x, t.path.points[5][1] - end.z) < t.path.length / 2 + 24)
      const free = (s: number) => {
        const p = lane.path.at(s)
        return others.every((t) => [-0.9, 0, 0.9].every((e) => [t.path, t.from.path].every((w) => w.near(p.x - p.dz * e, p.z + p.dx * e).d > 1.65)))
      }
      const most = Math.min(18, lane.path.length - 7)
      // The whole flank counts, not only the bonnet.
      while (lane.stop < most && ![0, 1.5, 3, 4.5].every((e) => free(lane.path.length - lane.stop - e))) lane.stop += 0.5
    }
  }
  private overlaps() {
    const boxes = this.lanes.map(({ path: { points } }) => {
      const xs = points.map((p) => p[0]), zs = points.map((p) => p[1])
      return [Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...zs) - 2, Math.max(...zs) + 2]
    })
    this.lanes.forEach((a, i) => this.lanes.forEach((b, j) => {
      const p = boxes[i], q = boxes[j]
      if (a.link === b.link || p[0] > q[1] || q[0] > p[1] || p[2] > q[3] || q[2] > p[3]) return
      for (let s = 0; s < a.path.length; s++) {
        const at = a.path.at(s), n = b.path.near(at.x, at.z)
        if (n.d < 2.2 && n.s > 0 && n.s < b.path.length) { a.over.push(b); return }
      }
    }))
  }
  /** Closest street to a point; with a heading, the one that goes the same way. */
  nearest(x: number, z: number, heading?: number) {
    let best = Infinity, found = { link: 0, s: 0, d: Infinity }
    const hx = heading === undefined ? 0 : -Math.cos(heading), hz = heading === undefined ? 0 : Math.sin(heading)
    this.middles.forEach((path, link) => {
      const { s, d } = path.near(x, z), a = path.at(s), score = d + (heading === undefined ? 0 : 9 * (1 - (a.dx * hx + a.dz * hz)))
      if (score < best) { best = score; found = { link, s, d } }
    })
    return found
  }
  /** Shortest legal way between two points of the network. */
  route(from: { link: number; s: number }, to: { link: number; s: number }): { points: XY[]; length: number } | undefined {
    const cost = new Map<number, number>(), came = new Map<number, number>(), open = new Set<number>()
    const start = from.link, line: XY[] = []
    let links: number[] | undefined
    if (start === to.link && to.s >= from.s) links = [start]
    else {
      // The starting street counts as not visited, since the way may come back to it.
      for (const n of this.links[start].next) { cost.set(n, this.middles[start].length - from.s); came.set(n, -1); open.add(n) }
      while (open.size) {
        let now = -1
        for (const i of open) if (now < 0 || cost.get(i)! < cost.get(now)!) now = i
        open.delete(now)
        if (now === to.link) { links = []; for (let i = now; i >= 0; i = came.get(i)!) links.unshift(i); links.unshift(start); break }
        for (const n of this.links[now].next) {
          const c = cost.get(now)! + this.middles[now].length + 8
          if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); came.set(n, now); open.add(n) }
        }
      }
    }
    if (!links) return
    links.forEach((id, i) => {
      const m = this.middles[id], last = i === links!.length - 1
      if (i) line.push(...curve(this.middles[links![i - 1]], m).slice(1, -1))
      line.push(...m.cut(i ? 0 : from.s, last ? to.s : m.length))
    })
    return { points: line, length: new Path(line).length }
  }
}
/** Whether two cars could touch on these ways. */
function meet(a: Path, b: Path) {
  if (dist(a.points[5], b.points[5]) > a.length / 2 + b.length / 2 + 2.3) return false
  for (let i = 0; i <= a.length; i += 0.8) { const p = a.at(i); if (b.near(p.x, p.z).d < 2.3) return true }
  return false
}
/** Points every few metres, for drawing. */
export function spaced(points: XY[], step: number): XY[] {
  return points.flatMap((p, i) => {
    if (!i) return [p]
    const n = Math.max(1, Math.round(dist(p, points[i - 1]) / step))
    return Array.from({ length: n }, (_, k) => mix(points[i - 1], p, (k + 1) / n))
  })
}
