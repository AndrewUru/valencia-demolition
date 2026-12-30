import { clamp } from '../config.ts'
import { Packer, Reader } from '../geo/city.ts'
import { giorgeta, type Flyover } from '../geo/flyover.ts'
import { apart } from '../geo/profile.ts'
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

export class Lane {
  readonly out: Turn[] = []
  readonly into: Turn[] = []
  beside: Lane[] = []
  private waits?: number
  private under?: Lane[]
  readonly id: number
  readonly link: Link
  readonly k: number
  readonly path: Path
  private net: Network
  constructor(net: Network, id: number, link: Link, k: number, path: Path) { this.net = net; this.id = id; this.link = link; this.k = k; this.path = path }
  /** Level of the road at one of its points. */
  level(x: number, z: number) { return this.link.bridge?.level(x, z) ?? this.link.bore?.level(x, z) ?? 0 }
  /** Worked out beforehand by the import script. */
  known(stop: number, over: Lane[]) { this.waits = stop; this.under = over }
  /** How long before its end cars have to wait to leave the way of others free. */
  get stop() { return (this.waits ??= this.net.waiting(this)) }
  /** Lanes of other streets that run partly over this one, as mapped carriageways do once they are given a width. */
  get over() { return (this.under ??= this.net.overlapping(this)) }
}
/** Way through a junction from one lane to another. */
export class Turn {
  private others?: Turn[]
  private conflicts?: Turn[]
  readonly id: number
  readonly from: Lane
  readonly to: Lane
  readonly path: Path
  readonly angle: number
  /** Beyond the junction there is no room for a whole car, so its tail stays in the way. */
  get tight() { return this.to.path.length < 9 }
  private net: Network
  constructor(net: Network, id: number, from: Lane, to: Lane, path: Path, angle: number) { this.net = net; this.id = id; this.from = from; this.to = to; this.path = path; this.angle = angle }
  level(x: number, z: number) { return (this.from.link.bridge ?? this.to.link.bridge)?.level(x, z) ?? 0 }
  known(crosses: Turn[]) { this.others = crosses; this.conflicts = undefined }
  /** Preserve the imported 2D cache. Apply vertical separation when using it. */
  get candidates() { return (this.others ??= this.net.crossing(this)) }
  get crosses() {
    return this.conflicts ??= this.candidates.filter(o => {
      if (!this.from.link.bridge && !o.from.link.bridge) return true
      const p = this.path.at(this.path.length / 2), q = o.path.at(o.path.length / 2)
      return !apart(this.level(p.x, p.z), o.level(q.x, q.z))
    })
  }
}
export type Track = Lane | Turn
export const isTurn = (t: Track): t is Turn => t instanceof Turn

/** Things found by the squares of the map that their points and the stretches between them touch. */
class Grid<V> {
  private cells = new Map<number, V[]>()
  private size: number
  constructor(size: number) { this.size = size }
  private key(i: number, j: number) { return (i + 5000) * 10000 + j + 5000 }
  add(points: XY[], v: V) {
    const seen = new Set<number>()
    points.forEach((p, n) => {
      const q = points[Math.max(0, n - 1)], steps = Math.ceil(dist(p, q) / (this.size / 2)) || 1
      for (let s = 1; s <= steps; s++) { const [x, z] = mix(q, p, s / steps); seen.add(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) }
    })
    for (const k of seen) { const l = this.cells.get(k); if (l) l.push(v); else this.cells.set(k, [v]) }
  }
  around(x: number, z: number, reach: number) {
    const found = new Set<V>(), at = (v: number) => Math.floor(v / this.size)
    for (let i = at(x - reach); i <= at(x + reach); i++) for (let j = at(z - reach); j <= at(z + reach); j++) for (const v of this.cells.get(this.key(i, j)) ?? []) found.add(v)
    return found
  }
  /** Everything near a line. */
  along(points: XY[], reach: number) {
    const found = new Set<V>()
    for (const [x, z] of spaced(points, this.size / 2)) for (const v of this.around(x, z, reach)) found.add(v)
    return found
  }
}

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
  readonly bridge?: Flyover
  readonly links: Link[]
  readonly lanes: Lane[] = []
  readonly turns: Turn[] = []
  /** Middle of the lanes of each link, already cut at the junctions. */
  readonly middles: Path[] = []
  readonly of: Lane[][] = []
  private laneGrid = new Grid<Lane>(40)
  private turnGrid = new Grid<Turn>(40)
  private linkGrid = new Grid<number>(80)
  constructor(links: Link[]) {
    this.links = links
    this.bridge = giorgeta(links)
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
      const list = Array.from({ length: own }, (_, k) => new Lane(this, this.lanes.length + k, l, k, cut(l.lanes === 1 && l.both ? 0 : place(k))))
      list.forEach((a, k) => { a.beside = [list[k - 1], list[k + 1]].filter(Boolean) })
      this.lanes.push(...list)
      for (const lane of list) this.laneGrid.add(lane.path.points, lane)
      this.of.push(list)
      this.middles.push(cut(place((own - 1) / 2)))
      this.linkGrid.add(this.middles.at(-1)!.points, l.id)
    }
    const total = this.lanes.length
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
          const turn = new Turn(this, total + this.turns.length, lane, to, new Path(curve(lane.path, to.path)), w.angle)
          lane.out.push(turn)
          to.into.push(turn)
          this.turns.push(turn)
          this.turnGrid.add(turn.path.points, turn)
        }
      }
    }
  }
  /**
   * Stop lines and conflicts of the whole network, which take seconds to work out.
   * They refer to lanes and turns by number, so they only suit the links they came from.
   */
  detail() {
    const p = new Packer()
    p.count(this.lanes.length); p.count(this.turns.length)
    // Overlaps and conflicts are mutual even if only one of the two notices.
    const over = this.lanes.map((l) => new Set(l.over))
    for (const l of this.lanes) for (const o of l.over) over[o.id].add(l)
    for (const l of this.lanes) {
      p.count(l.stop * 2); p.count(over[l.id].size)
      for (const o of over[l.id]) p.count(o.id)
    }
    // Each conflict is written once.
    const later = this.turns.map(() => new Set<number>())
    for (const t of this.turns) for (const o of t.candidates) later[Math.min(t.id, o.id) - this.lanes.length].add(Math.abs(o.id - t.id))
    for (const set of later) {
      const list = [...set].sort((a, b) => a - b)
      p.count(list.length)
      list.forEach((d, i) => p.count(d - (list[i - 1] ?? 0)))
    }
    return p.text
  }
  learn(detail: string) {
    const r = new Reader(detail)
    if (r.count() !== this.lanes.length || r.count() !== this.turns.length) throw Error('Red de tráfico incoherente: ejecuta npm run import:roads')
    for (const l of this.lanes) { const stop = r.count() / 2; l.known(stop, Array.from({ length: r.count() }, () => this.lanes[r.count()])) }
    const crosses = this.turns.map(() => [] as Turn[])
    this.turns.forEach((t, i) => {
      for (let n = r.count(), at = i; n > 0; n--) { at += r.count(); crosses[i].push(this.turns[at]); crosses[at].push(t) }
    })
    this.turns.forEach((t, i) => t.known(crosses[i]))
    return this
  }
  /** By geometry, since neighbouring junctions also get in each other's way. */
  crossing(a: Turn) {
    const whole = (t: Turn) => (t.tight ? new Path([...t.path.points, ...t.to.path.points.slice(1)]) : t.path), mine = whole(a)
    return [...this.turnGrid.along(mine.points, 14)].filter((b) => a !== b && a.from !== b.from && a.to !== b.from && b.to !== a.from && meet(mine, whole(b)))
  }
  overlapping(a: Lane) {
    return [...this.laneGrid.along(a.path.points, 4)].filter((b) => {
      if (a.link === b.link) return false
      for (let s = 0; s < a.path.length; s++) {
        const at = a.path.at(s), n = b.path.near(at.x, at.z)
        // One above the other they cross without meeting.
        if (n.d < 2.9 && n.s > 0 && n.s < b.path.length && !apart(a.level(at.x, at.z), b.level(at.x, at.z))) return true
      }
      return false
    })
  }
  waiting(lane: Lane) {
    const end = lane.path.at(lane.path.length), ways = new Set<Path>()
    for (const t of this.turnGrid.around(end.x, end.z, 26)) if (t.from.link !== lane.link && t.to.link !== lane.link) ways.add(t.path).add(t.from.path)
    const free = (s: number) => {
      const p = lane.path.at(s)
      return [-0.9, 0, 0.9].every((e) => [...ways].every((w) => w.near(p.x - p.dz * e, p.z + p.dx * e).d > 1.65))
    }
    const most = Math.min(26, lane.path.length - 7)
    let stop = 0
    // The whole flank counts, not only the bonnet.
    while (stop < most && ![0, 1.5, 3, 4.5].every((e) => free(lane.path.length - stop - e))) stop += 0.5
    return stop
  }
  /** Lanes with some part near a point. */
  around(x: number, z: number, reach: number) { return this.laneGrid.around(x, z, reach) }
  /** Closest street to a point at some height; with a heading, the one that goes the same way. */
  nearest(x: number, z: number, heading?: number, reach = 100, y = 0) {
    let best = Infinity, found = { link: 0, s: 0, d: Infinity }
    const hx = heading === undefined ? 0 : -Math.cos(heading), hz = heading === undefined ? 0 : Math.sin(heading)
    for (const link of this.linkGrid.around(x, z, reach)) {
      const path = this.middles[link], { s, d } = path.near(x, z), a = path.at(s), score = d + (heading === undefined ? 0 : 9 * (1 - (a.dx * hx + a.dz * hz)))
      if (score < best && !apart((this.links[link].bridge ?? this.links[link].bore)?.level(a.x, a.z) ?? 0, y)) { best = score; found = { link, s, d } }
    }
    return found
  }
  /** Shortest legal way between two points of the network. */
  route(from: { link: number; s: number }, to: { link: number; s: number }): { points: XY[]; length: number; links: number[] } | undefined {
    const cost = new Map<number, number>(), came = new Map<number, number>(), open = new Heap()
    const start = from.link, line: XY[] = [], goal = this.middles[to.link].at(to.s)
    /** Metres still ahead at the very least, which lets the search go straight for the goal. */
    const ahead = (i: number) => { const p = this.middles[i].points[0]; return Math.hypot(p[0] - goal.x, p[1] - goal.z) * 0.95 }
    let links: number[] | undefined
    if (start === to.link && to.s >= from.s) links = [start]
    else {
      // The starting street counts as not visited, since the way may come back to it.
      for (const n of this.links[start].next) { const c = this.middles[start].length - from.s; cost.set(n, c); came.set(n, -1); open.push(n, c + ahead(n)) }
      const done = new Set<number>()
      for (let now = open.pop(); now !== undefined; now = open.pop()) {
        if (done.has(now)) continue
        done.add(now)
        if (now === to.link) { links = []; for (let i = now; i >= 0; i = came.get(i)!) links.unshift(i); links.unshift(start); break }
        for (const n of this.links[now].next) {
          // Local streets cost a little more, as nobody crosses the city through them.
          const l = this.links[now], c = cost.get(now)! + this.middles[now].length * (l.rank > 1 ? 1 : 1.35) + 8
          if (c < (cost.get(n) ?? Infinity)) { cost.set(n, c); came.set(n, now); open.push(n, c + ahead(n)) }
        }
      }
    }
    if (!links) return
    links.forEach((id, i) => {
      const m = this.middles[id], last = i === links!.length - 1
      if (i) line.push(...curve(this.middles[links![i - 1]], m).slice(1, -1))
      line.push(...m.cut(i ? 0 : from.s, last ? to.s : m.length))
    })
    return { points: line, length: new Path(line).length, links }
  }
}
class Heap {
  private list: { v: number; w: number }[] = []
  push(v: number, w: number) {
    const l = this.list
    let i = l.push({ v, w }) - 1
    for (let p = (i - 1) >> 1; i > 0 && l[p].w > w; i = p, p = (i - 1) >> 1) [l[p], l[i]] = [l[i], l[p]]
  }
  pop() {
    const l = this.list, top = l[0], last = l.pop()
    if (!top || !last) return
    if (l.length) {
      l[0] = last
      for (let i = 0; ; ) {
        let c = i * 2 + 1
        if (c >= l.length) break
        if (l[c + 1]?.w < l[c].w) c++
        if (l[c].w >= l[i].w) break
        ;[l[c], l[i]] = [l[i], l[c]]
        i = c
      }
    }
    return top.v
  }
}
/** Whether two cars could touch on these ways. */
function meet(a: Path, b: Path) {
  if (dist(a.points[0], b.points[0]) > a.length + b.length + 2.4) return false
  for (let i = 0; i <= a.length; i += 0.8) { const p = a.at(i); if (b.near(p.x, p.z).d < 2.4) return true }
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
