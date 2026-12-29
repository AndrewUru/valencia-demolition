import { GAME, clamp, random } from '../config.ts'
import type { XY } from '../geo/projection.ts'
import { isTurn, wrap, type Lane, type Network, type Track, type Turn } from './network.ts'

const dt = GAME.step
/** Comfortable acceleration and braking, headway in seconds and distance kept when stopped. */
const ACCEL = 2, BRAKE = 2.6, HEADWAY = 1.2, GAP = 2.2
/** Metres: cars appear between the first two, out of sight, and leave beyond the third. */
const NEAR = 45, FAR = 210, LEAVE = 260
export type Kind = 'compact' | 'saloon' | 'van'
export const SIZES: Record<Kind, { length: number; width: number }> = {
  compact: { length: 4, width: 1.76 }, saloon: { length: 4.6, width: 1.8 }, van: { length: 5.2, width: 1.95 },
}
const paints = [0xe9ebea, 0xe9ebea, 0x23272b, 0x8d9498, 0x5c6469, 0xa3282a, 0x24467a, 0x3b6b8f, 0xc9b48c, 0x3f5a45]
export type Car = {
  id: number; kind: Kind; paint: number; length: number; half: number
  /** Lanes and turns ahead; the car is on the first one, `s` metres from its start. */
  route: Track[]; last?: Track; s: number; v: number
  pace: number; braking: boolean
  /** Turns booked and not yet left behind. */
  claims: Turn[]; waiting: number; blocked: number; horn: number
  /** Sideways remains of a lane change, spent over the next metres. */
  shift?: { x: number; z: number; run: number }
  x: number; z: number; heading: number
  /** Knocked off its lane: slides until it stops, and stays as an obstacle. */
  wreck?: { vx: number; vz: number; spin: number; age: number }
}
/** The machine of the player as seen by the traffic, in map coordinates. */
export type Body = { circles: XY[]; radius: number; x: number; z: number; vx: number; vz: number; heavy: boolean }
type Obstacle = { x: number; z: number; r: number; vx: number; vz: number }
export type Push = { dx: number; dz: number; loss: number }

/**
 * Cars around the player. Each one follows its lane, keeps its distance, books its
 * way through every junction and steers round what blocks its lane. There is no
 * rigid-body physics until something hits it.
 */
export class Traffic {
  readonly cars: Car[] = []
  /** What the scene should play: horns and crashes since the last reading. */
  events: { kind: 'horn' | 'crash'; x: number; z: number; power: number }[] = []
  /** Cars wanted around the player. */
  amount: number
  readonly net: Network
  /** Where a lane or a turn is closed at present by a level crossing. */
  closing?: (t: Track) => number[]
  private rand: () => number
  private on = new Map<number, Car[]>()
  private claims = new Map<Turn, Car[]>()
  private bodies: Obstacle[] = []
  private due = 0
  private ids = 0
  private solid?: (x: number, z: number, r: number) => XY | undefined
  constructor(net: Network, amount: number, solid?: Traffic['solid'], seed = 7) {
    this.net = net
    this.amount = amount
    this.solid = solid
    this.rand = random(seed)
  }

  /** Fill the streets at once, before the player can see them. */
  fill(x: number, z: number) {
    for (let i = 0; i < 400 && this.cars.length < this.amount; i++) this.spawn({ x, z }, () => false, 22)
  }
  clear() {
    this.cars.length = 0
    this.claims.clear()
    this.events.length = 0
  }
  /** Advance one step. Returns how the machine of the player is pushed, if it hits a car. */
  step(player?: Body, at: { x: number; z: number } | undefined = player, seen: (x: number, z: number) => boolean = () => false): Push | undefined {
    this.bodies = player ? player.circles.map(([x, z]) => ({ x, z, r: player.radius, vx: player.vx, vz: player.vz })) : []
    for (const c of this.cars) if (c.wreck) for (const e of [-1, 1]) this.bodies.push({ ...ends(c, e), r: 1, vx: c.wreck.vx, vz: c.wreck.vz })
    this.on.clear()
    for (const c of this.cars) if (!c.wreck) { const t = c.route[0].id, l = this.on.get(t); if (l) l.push(c); else this.on.set(t, [c]) }
    for (const c of this.cars) if (!c.wreck) this.plan(c)
    for (const c of this.cars) c.wreck ? this.slide(c) : this.advance(c)
    const push = player && this.collide(player)
    if (at && (this.due -= dt) <= 0) {
      this.due = 0.25
      this.retire(at, seen)
      if (this.cars.length < this.amount) this.spawn(at, seen, NEAR)
    }
    return push
  }

  /** Lanes and turns for the next metres, chosen at random. */
  private extend(c: Car) {
    let far = -c.s
    for (let i = 0; far < 70 || isTurn(c.route.at(-1)!); i++) {
      if (i === c.route.length) {
        const t = c.route[i - 1]
        if (isTurn(t)) c.route.push(t.to)
        else {
          // Main streets carry most of the traffic.
          const total = t.out.reduce((n, o) => n + o.to.link.rank, 0)
          let r = this.rand() * total
          c.route.push(t.out.find((o) => (r -= o.to.link.rank) < 0) ?? t.out[0])
        }
      }
      far += c.route[i].path.length
    }
  }
  private plan(c: Car) {
    this.extend(c)
    const top = (t: Track) => (isTurn(t) ? t.to.link.speed : t.link.speed) * c.pace
    let want = top(c.route[0]), gap = Infinity, lead = 0, reason = 0
    const follow = (d: number, v: number, why: number) => { if (d < gap) { gap = d; lead = v; reason = why } }
    const look = 14 + c.v * 3.2
    let base = -c.s
    for (let i = 0; i < c.route.length && base < look; i++) {
      const t = c.route[i]
      if (i && base > 0) want = Math.min(want, Math.sqrt(top(t) ** 2 + 2 * BRAKE * base))
      for (const { s, v } of t.path.slow) if (base + s > -2) want = Math.min(want, Math.sqrt(v * v + 2 * BRAKE * Math.max(0, base + s - 2)))
      for (const o of this.on.get(t.id) ?? []) if (o !== c && (i || o.s > c.s || (o.s === c.s && o.id < c.id))) follow(base + o.s - (o.length + c.length) / 2, o.v, 1)
      for (const s of this.closing?.(t) ?? []) {
        // Whoever can no longer stop, or is on the rails already, carries on.
        const d = base + s - c.length / 2 - 3.2
        if (d > -1.2 && d > (c.v * c.v) / 11 - 0.6) follow(Math.max(0.05, d + GAP), 0, 4)
      }
      if (!isTurn(t)) for (const l of t.over) if (!c.route.includes(l)) for (const r of [l, ...l.into]) for (const o of this.on.get(r.id) ?? []) {
        if (o === c) continue
        // At an angle, the bonnet or the tail may be in the way while the middle is not.
        for (const e of [0, 0.45, -0.45]) {
          const q = t.path.near(o.x - Math.cos(o.heading) * o.length * e, o.z + Math.sin(o.heading) * o.length * e)
          if (q.d < c.half + o.half + (e ? 0 : 0.25) && (i || q.s > c.s + (e ? c.length / 2 : 0))) follow(base + q.s - c.length / 2 - (e ? 0 : o.length / 2), o.v, 1)
        }
      }
      if (isTurn(t)) {
        // Whoever leaves the same lane another way still has the tail in it.
        for (const o of t.from.out) if (o !== t) for (const r of [o, o.to]) for (const q of this.on.get(r.id) ?? []) {
          const run = q.s + (r === o ? 0 : o.path.length)
          if (run < 45 && (i || run > c.s) && t.path.near(q.x, q.z).d < c.half + q.half + 0.3) follow(base + run - (q.length + c.length) / 2, q.v, 1)
          else {
            const tail = t.path.near(q.x + Math.cos(q.heading) * q.length * 0.45, q.z - Math.sin(q.heading) * q.length * 0.45)
            if (tail.d < c.half + q.half + 0.2 && (i || tail.s > c.s + c.length * 0.4)) follow(base + tail.s - c.length / 2, q.v, 1)
          }
        }
        if (i && !c.claims.includes(t)) {
          const line = base - t.from.stop - c.length / 2
          if (line < 5 + (c.v * c.v) / (2 * BRAKE) + c.v * 0.6 && this.free(c, t, Math.max(0, line))) this.book(c, t)
          if (!c.claims.includes(t)) { follow(line + GAP - 0.6, 0, 2); break }
        }
      }
      base += t.path.length
    }
    this.watch(c, Math.min(look, 45), (d, v) => follow(d, v, 3))
    const close = Math.max(0.05, gap), wanted = GAP + (reason === 3 ? 3.6 : 0) + Math.max(0, c.v * HEADWAY + (c.v * (c.v - lead)) / (2 * Math.sqrt(ACCEL * BRAKE)))
    let a = ACCEL * (1 - (c.v / Math.max(0.1, want)) ** 4 - (gap < Infinity ? (wanted / close) ** 2 : 0))
    if (gap < 0.4) a = -9
    a = clamp(a, -8.5, ACCEL)
    c.braking = a < -0.6 || c.v < 0.2
    c.v = Math.max(0, c.v + a * dt)
    c.waiting = reason === 2 && c.v < 0.4 ? c.waiting + dt : 0
    c.blocked = reason === 3 && c.v < 0.5 && gap < 9 ? c.blocked + dt : Math.max(0, c.blocked - dt * 2)
    if (c.blocked > 2.2) this.avoid(c)
    if (c.blocked > 3.5 && (c.horn -= dt) <= 0) {
      c.horn = 5 + this.rand() * 7
      this.events.push({ kind: 'horn', x: c.x, z: c.z, power: 1 })
    }
  }
  /** First obstacle on the way of the car. */
  private watch(c: Car, look: number, found: (d: number, v: number) => void) {
    for (const b of this.bodies) {
      if (Math.hypot(b.x - c.x, b.z - c.z) > look + b.r + 4) continue
      const reach = b.r + c.half + (c.shift ? 0.1 : 0.35)
      let i = 0, base = -c.s
      for (let d = c.length / 2 - 0.4; d < look; d += 1.1) {
        while (i < c.route.length - 1 && d - base > c.route[i].path.length) base += c.route[i++].path.length
        const p = c.route[i].path.at(d - base), side = this.aside(c, d)
        if (Math.hypot(p.x + side.x - b.x, p.z + side.z - b.z) < reach) { found(Math.max(0, d - c.length / 2 - 0.4), Math.max(0, b.vx * p.dx + b.vz * p.dz)); break }
      }
    }
  }
  /** Way through a junction: nobody in the middle, room beyond it, and nobody with preference about to arrive. */
  private free(c: Car, t: Turn, line: number) {
    for (const o of t.crosses) if (this.claims.get(o)?.some((q) => q !== c)) return false
    let room = Infinity
    for (const o of this.on.get(t.to.id) ?? []) room = Math.min(room, o.s - o.length / 2)
    for (const o of this.cars) if (o !== c && o.claims.some((q) => q.to === t.to) && o.route[0] !== t.to) room -= o.length + GAP
    for (const l of t.to.over) for (const o of this.on.get(l.id) ?? []) {
      const n = t.to.path.near(o.x, o.z)
      if (n.d < c.half + o.half + 0.25) room = Math.min(room, n.s - o.length / 2)
    }
    if (room < c.length + GAP) return false
    // Somebody stopped between two close junctions may have the tail in this one.
    if (c.waiting < 20) for (const o of this.cars) {
      if (o === c || o.v > 1.5 || o.wreck || o.route[0] === t.from || o.route[0] === t.to || Math.hypot(o.x - c.x, o.z - c.z) > t.path.length + 16) continue
      for (let s = 0; s < t.path.length + 5; s += 1.4) {
        const p = s < t.path.length ? t.path.at(s) : t.to.path.at(s - t.path.length)
        if (touch(o, p.x, p.z, c.half + 0.2)) return false
      }
    }
    if (c.waiting > 5) return true
    const mine = c.v < 1 ? Math.sqrt(line + t.path.length) + 1.5 : (line + t.path.length + 4) / Math.max(3, c.v)
    for (const o of t.crosses) {
      const { rank } = o.from.link, own = t.from.link.rank
      // Oncoming cars go before a left turn; otherwise, whoever comes from the right.
      const from = side(t, o), first = Math.abs(from) > 2.6 ? t.angle > -0.5 : from < 0
      if (o.from.link === t.from.link || rank < own || (rank === own && first)) continue
      for (const q of this.on.get(o.from.id) ?? [])
        if (q.route[1] === o && q.v > 1.5 && (o.from.path.length - q.s) / q.v < mine + 1) return false
    }
    // Some streets run across the way without a junction of their own.
    for (const l of new Set([...t.from.over, ...t.to.over])) for (const q of this.on.get(l.id) ?? []) {
      if (q === c || q.v < 1.5) continue
      for (let s = 0; s < t.path.length; s += 1.4) {
        const p = t.path.at(s), n = l.path.near(p.x, p.z)
        if (n.d < c.half + q.half + 0.3 && n.s > q.s - q.length / 2 && n.s > 0 && n.s < l.path.length && (n.s - q.s) / q.v < mine + 1) return false
      }
    }
    return true
  }
  private book(c: Car, t: Turn) {
    c.claims.push(t)
    const l = this.claims.get(t)
    if (l) l.push(c)
    else this.claims.set(t, [c])
  }
  private release(c: Car, which = c.claims) {
    for (const t of [...which]) {
      const l = this.claims.get(t)!
      l.splice(l.indexOf(c), 1)
      c.claims.splice(c.claims.indexOf(t), 1)
    }
  }
  booked(t: Turn) { return !!this.claims.get(t)?.length }
  /** Into the next lane when something stands in this one. */
  private avoid(c: Car) {
    const lane = c.route[0]
    if (isTurn(lane) || c.claims.length || c.shift) return
    for (const to of lane.beside) {
      const s = (c.s / lane.path.length) * to.path.length
      if (to.path.length - s < 12 || (this.on.get(to.id) ?? []).some((o) => o.s > s - 16 && o.s < s + 14)) continue
      const p = to.path.at(s), route: Track[] = [to]
      if (this.bodies.some((b) => { const n = to.path.near(b.x, b.z); return n.s > s - 3 && n.s < s + 22 && n.d < b.r + c.half + 0.15 })) continue
      Object.assign(c, { route, s, last: undefined, blocked: 0, shift: { x: c.x - p.x, z: c.z - p.z, run: 0 } })
      return
    }
  }
  private aside(c: Car, ahead: number) {
    if (!c.shift) return { x: 0, z: 0 }
    const t = clamp((c.shift.run + ahead) / 6.5, 0, 1), k = 1 - t * t * (3 - 2 * t)
    return { x: c.shift.x * k, z: c.shift.z * k }
  }
  private advance(c: Car) {
    c.s += c.v * dt
    if (c.shift && (c.shift.run += c.v * dt) > 9) c.shift = undefined
    while (c.s > c.route[0].path.length) {
      c.s -= c.route[0].path.length
      c.last = c.route.shift()
      if (c.route.length < 2) this.extend(c)
    }
    if (c.claims.length) this.release(c, c.claims.filter((t) => !c.route.includes(t) && (c.route[0] !== t.to || (!t.tight && c.s > c.length / 2 + 0.6))))
    this.pose(c)
  }
  /** The body follows both axles, not a single point. */
  private pose(c: Car) {
    const point = (d: number) => {
      let s = c.s + d, t = c.route[0]
      if (s < 0 && c.last) { t = c.last; s += t.path.length } else if (s > t.path.length && c.route[1]) { s -= t.path.length; t = c.route[1] }
      const p = t.path.at(s), a = this.aside(c, d)
      return { x: p.x + a.x, z: p.z + a.z }
    }
    const axle = c.length * 0.3, f = point(axle), r = point(-axle)
    c.x = (f.x + r.x) / 2; c.z = (f.z + r.z) / 2
    c.heading = Math.atan2(f.z - r.z, r.x - f.x)
  }

  private spawn(at: { x: number; z: number }, seen: (x: number, z: number) => boolean, least: number) {
    const lanes = [...this.net.around(at.x, at.z, FAR)]
    if (!lanes.length) return
    for (let i = 0; i < 24; i++) {
      const lane: Lane = lanes[Math.floor(this.rand() * lanes.length)]
      if (lane.path.length < 14 || !lane.out.length || this.rand() * 4 > lane.link.rank + 0.6) continue
      const s = 5 + this.rand() * (lane.path.length - 11), p = lane.path.at(s), d = Math.hypot(p.x - at.x, p.z - at.z)
      if (d < least || d > FAR || seen(p.x, p.z)) continue
      if (this.cars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 12) || this.bodies.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.r + 12)) continue
      const n = this.rand(), kind: Kind = n < 0.46 ? 'compact' : n < 0.84 ? 'saloon' : 'van', { length, width } = SIZES[kind]
      const car: Car = {
        id: ++this.ids, kind, paint: kind === 'van' && n < 0.95 ? 0xe9ebea : paints[Math.floor(this.rand() * paints.length)], length, half: width / 2,
        route: [lane], s, v: lane.link.speed * 0.5, pace: 0.82 + this.rand() * 0.2, braking: false, claims: [], waiting: 0, blocked: 0, horn: 0, x: p.x, z: p.z, heading: 0,
      }
      this.extend(car)
      this.pose(car)
      this.cars.push(car)
      return
    }
  }
  private retire(at: { x: number; z: number }, seen: (x: number, z: number) => boolean) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], d = Math.hypot(c.x - at.x, c.z - at.z)
      const done = d > LEAVE || (c.wreck ? c.wreck.age > 40 : c.blocked > 14 || c.waiting > 40)
      if (!done || (d < 420 && seen(c.x, c.z))) continue
      this.release(c)
      this.cars.splice(i, 1)
    }
  }

  private wreck(c: Car, vx: number, vz: number, spin: number) {
    if (!c.wreck) {
      this.release(c)
      c.wreck = { vx: -Math.cos(c.heading) * c.v, vz: Math.sin(c.heading) * c.v, spin: 0, age: 0 }
      c.v = 0
      c.braking = false
      c.shift = undefined
    }
    c.wreck.vx += vx; c.wreck.vz += vz; c.wreck.spin = clamp(c.wreck.spin + spin, -4, 4)
  }
  private slide(c: Car) {
    const w = c.wreck!, v = Math.hypot(w.vx, w.vz), k = Math.max(0, 1 - (6.5 * dt) / Math.max(0.01, v))
    w.age += dt
    w.vx *= k; w.vz *= k
    w.spin *= Math.max(0, 1 - 2.4 * dt)
    if (v < 0.05 && Math.abs(w.spin) < 0.05) { w.vx = w.vz = w.spin = 0; return }
    c.x += w.vx * dt; c.z += w.vz * dt
    c.heading = wrap(c.heading + w.spin * dt)
    for (const e of [-1, 1]) {
      const p = ends(c, e), free = this.solid?.(p.x, p.z, 0.95)
      if (!free) continue
      const x = free[0] - p.x, z = free[1] - p.z, l = Math.hypot(x, z) || 1, into = Math.min(0, (w.vx * x + w.vz * z) / l)
      c.x += x; c.z += z
      w.vx -= (into * 1.3 * x) / l; w.vz -= (into * 1.3 * z) / l
    }
    // One crash may lead to another.
    for (const o of this.cars) {
      if (o === c || Math.hypot(o.x - c.x, o.z - c.z) > 6) continue
      for (const e of [-1, 1]) {
        const p = ends(c, e), hit = touch(o, p.x, p.z, 0.9)
        if (!hit) continue
        c.x += hit.nx * hit.depth; c.z += hit.nz * hit.depth
        const into = -(w.vx * hit.nx + w.vz * hit.nz)
        if (into < 1) continue
        this.wreck(o, -hit.nx * into * 0.5, -hit.nz * into * 0.5, 0)
        w.vx += hit.nx * into * 0.6; w.vz += hit.nz * into * 0.6
        this.events.push({ kind: 'crash', x: p.x, z: p.z, power: into / 14 })
      }
    }
  }
  private collide(p: Body): Push | undefined {
    const out: Push = { dx: 0, dz: 0, loss: 0 }
    let any = false
    for (const c of this.cars) {
      if (Math.hypot(c.x - p.x, c.z - p.z) > p.radius + 9) continue
      for (const [x0, z0] of p.circles) {
        const hit = touch(c, x0 + out.dx, z0 + out.dz, p.radius)
        if (!hit) continue
        any = true
        const cv = c.wreck ? [c.wreck.vx, c.wreck.vz] : [-Math.cos(c.heading) * c.v, Math.sin(c.heading) * c.v]
        const into = -((p.vx - cv[0]) * hit.nx + (p.vz - cv[1]) * hit.nz)
        // A heavy machine sweeps cars aside; between cars both give way.
        const share = p.heavy ? 1 : into > 2 || c.wreck ? 0.5 : 0
        if (into > 2 || (p.heavy && into > 0)) {
          const k = into * (p.heavy ? 1.15 : 0.6), arm = (hit.px - c.x) * -hit.nz - (hit.pz - c.z) * -hit.nx
          this.wreck(c, -hit.nx * k, -hit.nz * k, clamp(-arm * k * 0.22, -3, 3))
          if (!p.heavy) out.loss = Math.max(out.loss, into * 0.55)
          if (into > 2) this.events.push({ kind: 'crash', x: hit.px, z: hit.pz, power: clamp(into / 14, 0.1, 1) })
        } else if (!c.wreck) c.v = Math.min(c.v, 0.5)
        if (c.wreck) { c.x -= hit.nx * hit.depth * share; c.z -= hit.nz * hit.depth * share }
        if (!p.heavy) { out.dx += hit.nx * hit.depth * (1 - share); out.dz += hit.nz * hit.depth * (1 - share) }
      }
    }
    return any ? out : undefined
  }
  /** An explosion throws the cars around it. */
  blast(x: number, z: number, radius: number, energy: number) {
    for (const c of this.cars) {
      const d = Math.hypot(c.x - x, c.z - z) || 1, k = 1 - d / (radius + 2.5)
      if (k > 0) this.wreck(c, ((c.x - x) / d) * k * (4 + energy * 4), ((c.z - z) / d) * k * (4 + energy * 4), (this.rand() - 0.5) * 6 * k)
    }
  }
}
/** Angle from one way in to another: positive when the other comes from the right. */
function side(t: Turn, o: Turn) {
  const a = t.from.path.at(t.from.path.length), b = o.from.path.at(o.from.path.length)
  // Whoever comes from the right moves towards our left.
  return Math.atan2(b.dx * a.dz - b.dz * a.dx, a.dx * b.dx + a.dz * b.dz)
}
function ends(c: Car, e: number) { return { x: c.x - Math.cos(c.heading) * c.length * 0.28 * e, z: c.z + Math.sin(c.heading) * c.length * 0.28 * e } }
/** Contact between a car, as a rectangle, and a circle. The normal points away from the car. */
export function touch(c: Pick<Car, 'x' | 'z' | 'heading' | 'length' | 'half'>, x: number, z: number, r: number) {
  const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), u = (x - c.x) * fx + (z - c.z) * fz, v = -(x - c.x) * fz + (z - c.z) * fx, l = c.length / 2
  const cu = clamp(u, -l, l), cv = clamp(v, -c.half, c.half), d = Math.hypot(u - cu, v - cv)
  if (d >= r) return
  let nu: number, nv: number, depth: number
  if (d > 1e-4) { nu = (u - cu) / d; nv = (v - cv) / d; depth = r - d }
  else if (l - Math.abs(u) < c.half - Math.abs(v)) { nu = Math.sign(u) || 1; nv = 0; depth = l - Math.abs(u) + r }
  else { nu = 0; nv = Math.sign(v) || 1; depth = c.half - Math.abs(v) + r }
  return { nx: nu * fx - nv * fz, nz: nu * fz + nv * fx, depth, px: c.x + cu * fx - cv * fz, pz: c.z + cu * fz + cv * fx }
}
