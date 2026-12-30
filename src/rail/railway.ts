import { clamp } from '../config.ts'
import { dist, type XY } from '../geo/projection.ts'
import type { RailMap, System } from '../geo/rail.ts'
import type { Block } from '../geo/city.ts'
import type { Lane, Track } from '../traffic/network.ts'
import { apart } from '../geo/profile.ts'
import { interlock, Route, type Hold } from './route.ts'

/** Seconds between decisions, and metres kept from whatever another train holds. */
const TICK = 0.1, KEEP = 15, TAIL = 4
export type Coach = { x: number; y: number; z: number; heading: number; slope: number }
export type Train = {
  id: number; route: Route; s: number; v: number
  /** Metres of route already booked: the train never passes this point. */
  limit: number
  /** Index of the next station, and seconds left at the present one. */
  next: number; dwell: number; at?: string
  stuck: number; over: boolean
  coaches: Coach[]
}
export type Barrier = { x: number; z: number; r: number }
export type Gate = { s: number; x: number; z: number; dx: number; dz: number; tram: boolean; passes: { route: Route; s: number }[] }
type Unseen = (x: number, z: number) => boolean
const never: Unseen = () => false

/** Every train on the map. Each one books the track ahead before running onto it, so two can never meet. */
export class Railway {
  readonly routes: Route[]
  readonly trains: Train[] = []
  /** The terminus lies in ruins: nothing runs in, and what is inside leaves. */
  shut = false
  readonly terminus: { at: XY; radius: number }
  private against: Set<string>
  private due: number[]
  private turns: (Route | undefined)[]
  private ids = 0
  private clock = 0
  private books = new Map<string, { train: Train; lo: number; hi: number }[]>()
  private gates = new Map<Track, Gate[]>()
  private rails = new Map<string, { way: number; route: Route; a: XY; b: XY; s: number; at: number; same: boolean }[]>()
  constructor(map: RailMap, terminus: Railway['terminus'] = { at: [-2198, 570], radius: 115 }) {
    this.terminus = terminus
    this.routes = map.lines.map((l, i) => new Route(i, l))
    this.against = interlock(this.routes, map.lines)
    // A train that ends beside the beginning of its way back simply changes ends.
    this.turns = this.routes.map((r) => !r.ends ? undefined : this.routes.find((o) => {
      if (o.system !== r.system || o.ref !== r.ref || !o.starts || o.path.length < r.length + 20) return false
      const head = r.path.at(r.stops.at(-1)!.s), tail = r.path.at(r.stops.at(-1)!.s - r.length)
      return o.path.near(head.x, head.z).d < 0.6 && o.path.near(tail.x, tail.z).d < 0.6 && o.path.near(head.x, head.z).s < o.path.near(tail.x, tail.z).s
    }))
    this.due = this.routes.map((r, i) => (r.stock.headway * ((i * 0.37) % 1)))
    this.lay()
  }
  /** Put trains all along the lines, as if the service had been running for a while. */
  fill() {
    this.trains.length = 0
    for (const r of this.routes) {
      const pace = r.stock.speed * (r.stops.length > 3 ? 0.55 : 0.8), step = pace * r.stock.headway
      for (let s = r.length + 2 + ((r.id * 613) % step); s < r.path.length - 30; s += step) this.add(r, s)
    }
  }
  step(dt: number, seen: Unseen = never, barriers: Barrier[] = []) {
    this.clock += dt
    if (this.clock >= TICK) {
      const t = this.clock
      this.clock = 0
      this.book()
      for (const train of this.trains) this.plan(train, t, barriers)
      this.schedule(t, seen)
    }
    for (const t of this.trains) this.run(t, dt)
  }

  /** Whatever each train holds at present, from its tail to its limit. */
  private book() {
    this.books.clear()
    for (const t of this.trains) this.hold(t, t.s - t.route.length - TAIL, t.limit)
  }
  private hold(t: Train, from: number, to: number) {
    for (const h of t.route.holds) {
      if (h.s0 > to) break
      if (h.s1 < from) continue
      const list = this.books.get(h.key), [lo, hi] = this.span(t.route, h, from, to), old = list?.find((b) => b.train === t && b.hi >= lo && b.lo <= hi)
      if (old) { old.lo = Math.min(old.lo, lo); old.hi = Math.max(old.hi, hi) }
      else if (list) list.push({ train: t, lo, hi })
      else this.books.set(h.key, [{ train: t, lo, hi }])
    }
  }
  /** Part of a way covered between two distances of the route. */
  private span(r: Route, h: Hold, from: number, to: number): [number, number] {
    if (h.key[0] !== 'w') return [0, 0]
    const a = Math.max(0, from - h.s0), b = Math.min(h.s1, to) - h.s0, w = r.ways.find((w) => w.s === h.s0 && 'w' + w.way === h.key)!
    return w.to > w.from ? [w.from + a, w.from + b] : [w.from - b, w.from - a]
  }
  /** Whether a route ends within a run of single track: with a second train behind, the first could not come back. */
  private dead(r: Route, key: string) { return r.ends && r.holds.some((h) => h.key === key && h.s1 >= r.stops.at(-1)!.s) }
  /** First point between two distances that another train holds. */
  private conflict(r: Route, from: number, to: number, me?: Train) {
    let first = Infinity
    for (const h of r.holds) {
      if (h.s0 > to || h.s0 > first) break
      if (h.s1 < from) continue
      const list = this.books.get(h.key)
      if (!list) continue
      const [lo, hi] = this.span(r, h, from, to)
      for (const b of list) {
        if (b.train === me) continue
        if (h.zone) { if (this.dead(r, h.key) || this.dead(b.train.route, h.key) || this.against.has(`${h.key.slice(1)}:${r.id}:${b.train.route.id}`)) first = Math.min(first, h.s0) }
        else if (h.key[0] === 'n') first = Math.min(first, h.s0)
        else if (b.hi >= lo && b.lo <= hi) {
          const w = r.ways.find((w) => w.s === h.s0 && 'w' + w.way === h.key)!
          first = Math.min(first, Math.max(from, h.s0 + (w.to > w.from ? b.lo - w.from : w.from - b.hi)))
        }
      }
    }
    return first
  }
  private plan(t: Train, dt: number, barriers: Barrier[]) {
    const { route: r, route: { stock } } = t, station = r.stops[t.next], end = r.ends ? r.stops.at(-1)!.s : r.path.length + 400
    // Nothing is booked beyond the platform until the doors close.
    const target = station ? station.s : end
    const want = Math.min(target, t.s + (t.v * t.v) / (2 * stock.brake) + t.v * 1.2 + 20)
    if (t.dwell <= 0 && want > t.limit) {
      let stop = this.conflict(r, t.limit, want + KEEP, t) - KEEP
      if (this.shut && !this.inside(t)) stop = Math.min(stop, this.entry(r) - KEEP)
      const limit = Math.max(t.limit, Math.min(want, stop))
      if (limit > t.limit) { t.limit = limit; this.hold(t, t.s, limit) }
    }
    let room = t.limit - t.s, block = false
    const head = t.coaches[0]
    if (head.y > -3) for (const b of barriers) {
      if (Math.hypot(b.x - head.x, b.z - head.z) > 170 + b.r) continue
      // The nose may be over the obstacle already, so look from the first axle.
      for (let d = -2; d < Math.min(room + 6, (t.v * t.v) / (2 * stock.brake) + 34); d += 1.5) {
        const p = r.path.at(t.s + d)
        if (Math.hypot(p.x - b.x, p.z - b.z) > b.r + stock.width / 2 + 0.35) continue
        room = Math.min(room, d - 2.5); block = true
        break
      }
    }
    if (t.dwell > 0) {
      t.dwell -= dt
      t.v = 0
      if (t.dwell <= 0) this.leave(t)
      return
    }
    const top = Math.min(stock.speed, r.starts && t.s < 260 ? 11 : Infinity, r.ends && r.path.length - t.s < 260 ? 11 : Infinity), slow = Math.sqrt(2 * stock.brake * Math.max(0, room - 0.2))
    t.v = room <= 0.25 ? 0 : slow < t.v ? Math.max(slow, t.v - (block ? 3.2 : stock.brake * 1.5) * dt) : Math.min(top, slow, t.v + stock.accel * dt)
    if (block && room < 1) t.v = 0
    if (station && station.s - t.s < 0.5) {
      t.at = station.name
      t.dwell = stock.dwell
      t.v = 0
    }
    t.stuck = t.v < 0.1 && t.dwell <= 0 ? t.stuck + dt : 0
  }
  private leave(t: Train) {
    t.dwell = 0
    t.at = undefined
    t.next++
    if (t.next < t.route.stops.length || !t.route.ends) return
    const back = this.turns[t.route.id]
    if (!back) { t.over = true; return }
    const { path, length } = t.route, tail = path.at(t.s - length), s = back.path.near(tail.x, tail.z).s
    t.route = back
    t.s = t.limit = Math.max(s, length + 1)
    t.next = back.stops.findIndex((p) => p.s > t.s + 12)
    if (t.next < 0) t.next = back.stops.length
    this.pose(t)
  }
  private run(t: Train, dt: number) {
    if (!t.v) return
    t.s = Math.min(t.s + t.v * dt, Math.max(t.s, t.limit))
    this.pose(t)
  }
  private pose(t: Train) {
    const { path, stock, y } = { path: t.route.path, stock: t.route.stock, y: (s: number) => t.route.y(s) }
    for (let i = 0; i < stock.cars; i++) {
      const s = t.s - (i + 0.5) * stock.car, a = path.at(s + stock.car * 0.36), b = path.at(s - stock.car * 0.36), ya = y(s + stock.car * 0.36), yb = y(s - stock.car * 0.36)
      const c = (t.coaches[i] ??= { x: 0, y: 0, z: 0, heading: 0, slope: 0 })
      c.x = (a.x + b.x) / 2; c.z = (a.z + b.z) / 2; c.y = (ya + yb) / 2
      c.heading = Math.atan2(a.z - b.z, b.x - a.x)
      c.slope = Math.atan2(ya - yb, stock.car * 0.72)
    }
  }
  private inside(t: Train) { const h = t.coaches[0]; return Math.hypot(h.x - this.terminus.at[0], h.z - this.terminus.at[1]) < this.terminus.radius }
  /** Distance at which a route comes into the terminus. */
  private entry(r: Route) {
    if (!r.ends || r.system !== 'cercanias') return Infinity
    for (let s = Math.max(0, r.path.length - 400); s < r.path.length; s += 4) { const p = r.path.at(s); if (Math.hypot(p.x - this.terminus.at[0], p.z - this.terminus.at[1]) < this.terminus.radius) return s }
    return Infinity
  }
  /** Whether a route sets out from the terminus. */
  leaving(r: Route) { const p = r.path.at(0); return Math.hypot(p.x - this.terminus.at[0], p.z - this.terminus.at[1]) < this.terminus.radius + 20 }
  private add(r: Route, s: number, dwell = 0) {
    if (this.shut && this.leaving(r)) return
    const next = r.stops.findIndex((p) => p.s > s - 0.5), t: Train = { id: 0, route: r, s, v: 0, limit: s, next: next < 0 ? r.stops.length : next, dwell, stuck: 0, over: false, coaches: [] }
    this.book()
    if (this.conflict(r, s - r.length - KEEP, s + KEEP) < Infinity) return
    t.id = ++this.ids
    if (dwell && r.stops[t.next]) t.at = r.stops[t.next].name
    this.pose(t)
    this.trains.push(t)
    return t
  }
  private hidden(t: Train, seen: Unseen) { return t.coaches.every((c) => c.y < -4.5 || !seen(c.x, c.z)) }
  private schedule(dt: number, seen: Unseen) {
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const t = this.trains[i], gone = t.s - t.route.length > t.route.path.length
      if ((t.over || gone || t.stuck > 150) && (this.hidden(t, seen) || t.s > t.route.path.length + 380)) this.trains.splice(i, 1)
    }
    this.routes.forEach((r, i) => {
      if ((this.due[i] -= dt) > 0) return
      const first = r.starts ? r.stops[0].s : r.length + 1, a = r.path.at(first), b = r.path.at(first - r.length)
      // Try again shortly when there is no room or it would appear before the player.
      this.due[i] = 6
      if ((r.y(first) > -4 && (seen(a.x, a.z) || seen(b.x, b.z) || seen((a.x + b.x) / 2, (a.z + b.z) / 2)))) return
      if (this.trains.some((t) => t.route === r && t.s < r.stock.speed * r.stock.headway * 0.35)) return
      if (this.add(r, first, r.starts ? r.stock.dwell : 0)) this.due[i] = r.stock.headway
    })
  }

  /** Surface rails in a grid, to find where they cross the lanes. */
  private lay() {
    const had = new Set<string>()
    for (const r of this.routes) {
      let s = 0
      r.path.points.forEach((b, i, all) => {
        if (!i) return
        const a = all[i - 1], l = dist(a, b), mid = s + l / 2, w = r.ways.filter((w) => w.s <= mid).at(-1)!, forward = w.to > w.from, at = w.from + (forward ? 1 : -1) * (s - w.s)
        s += l
        const key = w.way + ':' + Math.round(Math.min(at, at + (forward ? l : -l)))
        if (r.y(mid) < 0 || had.has(key)) return
        had.add(key)
        const seg = { way: w.way, route: r, a, b, s: s - l, at, same: forward }
        for (let x = Math.floor(Math.min(a[0], b[0]) / 50); x <= Math.floor(Math.max(a[0], b[0]) / 50); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 50); z <= Math.floor(Math.max(a[1], b[1]) / 50); z++) {
          const k = x + ',' + z, list = this.rails.get(k)
          if (list) list.push(seg); else this.rails.set(k, [seg])
        }
      })
    }
  }
  /** Level crossings on a lane or a turn. Tracks side by side count as one. */
  crossings(track: Track): Gate[] {
    const known = this.gates.get(track)
    if (known) return known
    const found: Gate[] = [], points = track.path.points
    let run = 0
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i], l = dist(p, q), seen = new Set<object>()
      for (let x = Math.floor(Math.min(p[0], q[0]) / 50); x <= Math.floor(Math.max(p[0], q[0]) / 50); x++) for (let z = Math.floor(Math.min(p[1], q[1]) / 50); z <= Math.floor(Math.max(p[1], q[1]) / 50); z++) for (const g of this.rails.get(x + ',' + z) ?? []) {
        if (seen.has(g)) continue
        seen.add(g)
        const ex = q[0] - p[0], ez = q[1] - p[1], fx = g.b[0] - g.a[0], fz = g.b[1] - g.a[1], det = ex * fz - ez * fx
        if (Math.abs(det) < 1e-6) continue
        const t = ((g.a[0] - p[0]) * fz - (g.a[1] - p[1]) * fx) / det, u = ((g.a[0] - p[0]) * ez - (g.a[1] - p[1]) * ex) / det
        if (t < 0 || t > 1 || u < 0 || u > 1) continue
        // Below the rails there is nothing to close.
        if (apart(track.level(p[0] + ex * t, p[1] + ez * t), 0)) continue
        const at = g.at + (g.same ? 1 : -1) * u * Math.hypot(fx, fz)
        found.push({ s: run + t * l, x: p[0] + ex * t, z: p[1] + ez * t, dx: ex / l, dz: ez / l, tram: g.route.system === 'tram', passes: this.routes.flatMap((r) => r.where(g.way, at).map((s) => ({ route: r, s }))) })
      }
      run += l
    }
    found.sort((a, b) => a.s - b.s)
    const joined: Gate[] = []
    for (const g of found) { const last = joined.at(-1); if (last && g.s - last.s < 14) { last.passes.push(...g.passes); last.tram &&= g.tram } else joined.push(g) }
    this.gates.set(track, joined)
    return joined
  }
  /** Closed from a few seconds before a train until its tail has passed. */
  closed(g: Gate) {
    return this.trains.some((t) => g.passes.some((p) => p.route === t.route && t.s - t.route.length < p.s + 4 && t.s > p.s - Math.max(18, t.v * 7) && !(t.dwell > 5 && t.s < p.s)))
  }
  closing = (track: Track) => this.crossings(track).filter((g) => this.closed(g)).map((g) => g.s)
  /** Crossings near a point, to draw their barriers. */
  gatesOn(lanes: Iterable<Lane>) { return [...lanes].flatMap((l) => this.crossings(l)) }

  /** Coaches on the surface near a point, as walls for the machines. */
  walls(x: number, z: number, reach: number): Block[] {
    const out: Block[] = []
    for (const t of this.trains) {
      if (Math.hypot(t.coaches[0].x - x, t.coaches[0].z - z) > reach + t.route.length) continue
      const { car, width, height } = t.route.stock
      t.coaches.forEach((c, i) => {
        if (c.y < -2 || Math.hypot(c.x - x, c.z - z) > reach) return
        const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), l = car / 2 + (i < t.coaches.length - 1 ? 0.2 : 0), w = width / 2
        const corner = (u: number, v: number): XY => [c.x + fx * u - fz * v, c.z + fz * u + fx * v]
        out.push({ seed: 0, height: height + c.y, base: c.y, ring: [corner(-l, -w), corner(l, -w), corner(l, w), corner(-l, w)] })
      })
    }
    return out
  }

  /** Stations of the lines near a point: name, lines that call there and where each one halts. */
  calls(at: XY, reach: number) {
    const out: { route: Route; stop: number; d: number }[] = []
    for (const route of this.routes) {
      let best: { route: Route; stop: number; d: number } | undefined
      route.stops.forEach((p, stop) => {
        for (const k of [0.1, 0.5, 0.9]) { const q = route.path.at(p.s - route.length * k), d = Math.hypot(q.x - at[0], q.z - at[1]); if (d < (best?.d ?? reach)) best = { route, stop, d } }
      })
      if (best && !(route.ends && best.stop === route.stops.length - 1)) out.push(best)
    }
    return out
  }
  /** Seconds until a train of a route opens its doors at a station, roughly. */
  wait(route: Route, stop: number) {
    const s = route.stops[stop].s
    let best = Infinity
    for (const t of this.trains) {
      if (t.route !== route || t.next > stop) continue
      if (t.next === stop && t.dwell > 0) return 0
      best = Math.min(best, (s - t.s) / (route.stock.speed * 0.8) + (stop - t.next) * route.stock.dwell)
    }
    // Nothing on the way yet: when the next one sets out, and its trip here.
    return Math.min(best, Math.max(20, this.due[route.id]) + (route.starts ? stop * 45 : (s - route.length) / (route.stock.speed * 0.8) + stop * route.stock.dwell))
  }
  /** Let time go by until a train of the route stands at a station with its doors open. */
  await(route: Route, stop: number, barriers: Barrier[] = [], most = 900): Train | undefined {
    for (let t = 0; t < most; t += TICK) {
      const here = this.trains.find((v) => v.route === route && v.next === stop && v.dwell > 6)
      if (here) return here
      this.step(TICK, never, barriers)
    }
  }
  count(system: System) { return this.trains.filter((t) => t.route.system === system).length }
}
export const eta = (s: number) => (s < 8 ? 'en el andén' : s === Infinity ? 'más tarde' : s < 60 ? `${Math.ceil(s / 10) * 10} s` : `${Math.round(clamp(s / 60, 1, 99))} min`)
