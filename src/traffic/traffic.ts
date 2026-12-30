import { GAME, clamp, random } from '../config.ts'
import { apart } from '../geo/profile.ts'
import type { XY } from '../geo/projection.ts'
import { isTurn, wrap, type Lane, type Network, type Track, type Turn } from './network.ts'
import type { Signals } from './signals.ts'

const dt = GAME.step
/** Comfortable acceleration and braking, headway in seconds and distance kept when stopped. */
const ACCEL = 2, BRAKE = 2.6, HEADWAY = 1.2, GAP = 2.2
/** Metres: cars appear between the first two, out of sight, and leave beyond the third. */
const NEAR = 45, FAR = 210, LEAVE = 260
export type Kind = 'compact' | 'saloon' | 'suv' | 'taxi' | 'van' | 'truck' | 'bus' | 'moto' | 'police'
/** Metres, tonnes, comfortable acceleration and how many of each hundred vehicles there are. */
export const SIZES: Record<Kind, { length: number; width: number; mass: number; accel: number; share: number }> = {
  compact: { length: 4, width: 1.76, mass: 1.1, accel: ACCEL, share: 27 }, saloon: { length: 4.6, width: 1.8, mass: 1.4, accel: ACCEL, share: 18 },
  suv: { length: 4.5, width: 1.88, mass: 1.7, accel: ACCEL, share: 14 }, taxi: { length: 4.6, width: 1.8, mass: 1.5, accel: 2.2, share: 9 },
  van: { length: 5.2, width: 1.95, mass: 2.1, accel: 1.7, share: 10 }, truck: { length: 6.6, width: 2.2, mass: 5, accel: 1.3, share: 5 },
  bus: { length: 11.2, width: 2.5, mass: 13, accel: 1.1, share: 4 }, moto: { length: 2, width: 0.8, mass: 0.25, accel: 2.8, share: 10 },
  police: { length: 4.5, width: 1.88, mass: 1.7, accel: 2.4, share: 3 },
}
const KINDS = Object.keys(SIZES) as Kind[]
/** Vehicles that need wide streets, and the mass of the car of the player. */
const LONG = 6, OWN = 1.4
const paints = [0xe9ebea, 0xe9ebea, 0x23272b, 0x8d9498, 0x5c6469, 0xa3282a, 0x24467a, 0x3b6b8f, 0xc9b48c, 0x3f5a45]
export type Car = {
  id: number; kind: Kind; paint: number; length: number; half: number
  /** Lanes and turns ahead; the car is on the first one, `s` metres from its start. */
  route: Track[]; last?: Track; s: number; v: number
  pace: number; braking: boolean
  /** Turns booked and not yet left behind, and metres run on leaving each one. */
  claims: Turn[]; left: Map<Turn, number>; waiting: number; blocked: number; horn: number
  /** Sideways remains of a lane change, spent over the next metres. */
  shift?: { x: number; z: number; run: number; over: number; from: Lane }
  /** Seconds wishing to overtake, and side of the indicator: -1 left, 1 right. */
  eager: number; signal: number
  x: number; z: number; heading: number
  /** Level of the road under it, and its slope: positive uphill. */
  y: number; slope: number
  /** What only the drawing needs: metres run and lean of the body. */
  run: number; roll: number; pitch: number
  /** At the wheel by itself, off the lanes, and angle of its front wheels. */
  steer?: () => void; turn: number
  /** Deepest dent, in the axes of the car, total damage from 0 to 1 and whether it has burnt. */
  dent?: { x: number; z: number; depth: number }; damage: number; burnt: number
  /** Knocked off its lane: slides until it stops, and stays as an obstacle. */
  wreck?: { vx: number; vz: number; spin: number; age: number }
}
/** The machine of the player as seen by the traffic, in map coordinates. */
export type Body = { circles: XY[]; radius: number; x: number; z: number; vx: number; vz: number; heavy: boolean; mass?: number; y?: number }
type Obstacle = { x: number; z: number; y: number; r: number; vx: number; vz: number }
export type Push = { dx: number; dz: number; loss: number }

/**
 * Cars around the player. Each one follows its lane, keeps its distance, books its
 * way through every junction and steers round what blocks its lane. There is no
 * rigid-body physics until something hits it.
 */
export class Traffic {
  readonly cars: Car[] = []
  /** What the scene should play: horns, crashes and smoke since the last reading. */
  events: { kind: 'horn' | 'crash' | 'smoke'; x: number; z: number; y: number; power: number }[] = []
  /** Cars wanted around the player. */
  amount: number
  readonly net: Network
  /** Where a lane or a turn is closed at present by a level crossing. */
  closing?: (t: Track) => number[]
  /** Traffic lights, if there are any. */
  signals?: Signals
  /** Level of the ground under a point, looking down from a height. Without it everything off the lanes is at zero. */
  floor?: (x: number, z: number, from: number) => number
  private rand: () => number
  private on = new Map<number, Car[]>()
  private claims = new Map<Turn, Car[]>()
  private bodies: Obstacle[] = []
  private due = 0
  private player?: Body
  /** The machine of the player in this step, for whoever is after it. */
  get suspect() { return this.player }
  private ids = 0
  private solid?: (x: number, z: number, r: number, y: number) => XY | undefined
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
  step(player?: Body, at: { x: number; z: number } | undefined = player, seen: (x: number, z: number, y?: number) => boolean = () => false): Push | undefined {
    this.signals?.step(dt)
    this.player = player
    this.bodies = player ? player.circles.map(([x, z]) => ({ x, z, y: player.y ?? 0, r: player.radius, vx: player.vx, vz: player.vz })) : []
    for (const c of this.cars) if (c.wreck) for (const d of discs(c)) this.bodies.push({ ...d, y: c.y, vx: c.wreck.vx, vz: c.wreck.vz })
    else if (c.steer) for (const d of discs(c)) this.bodies.push({ ...d, y: c.y, vx: -Math.cos(c.heading) * c.v, vz: Math.sin(c.heading) * c.v })
    this.on.clear()
    for (const c of this.cars) if (!c.wreck && !c.steer) { const t = c.route[0].id, l = this.on.get(t); if (l) l.push(c); else this.on.set(t, [c]) }
    for (const c of this.cars) if (!c.wreck && !c.steer) this.plan(c)
    for (const c of this.cars) { if (c.wreck) this.slide(c); else if (c.steer) c.steer(); else this.advance(c) }
    const push = player && this.collide(player)
    if (at && (this.due -= dt) <= 0) {
      this.due = 0.25
      this.retire(at, seen)
      if (this.cars.reduce((n, c) => n + Number(!c.steer), 0) < this.amount) this.spawn(at, seen, NEAR)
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
          // Main streets carry most of the traffic, and nearly all the long vehicles.
          const wide = c.length > LONG ? t.out.filter((o) => o.to.link.rank > 1 && o.to.path.length > c.length + 3 && this.roomy(o)) : [], ahead = wide.filter((o) => o.to.out.some((q) => this.roomy(q))), out = ahead.length ? ahead : wide.length ? wide : t.out
          const like = (o: Turn) => (c.length > LONG && Math.abs(o.angle) < 0.5 ? 3 : 1) * o.to.link.rank
          let r = this.rand() * out.reduce((n, o) => n + like(o), 0)
          c.route.push(out.find((o) => (r -= like(o)) < 0) ?? out[0])
        }
      }
      far += c.route[i].path.length
    }
  }
  private fits = new Map<Turn, boolean>()
  /** Whether a bus gets through without its flanks reaching where others drive or wait. */
  private roomy(t: Turn) {
    const known = this.fits.get(t)
    if (known !== undefined) return known
    const { length, width } = SIZES.bus, axle = length * 0.3, all = [t.from, t, t.to] as const
    const point = (s: number) => (s < 0 ? all[0].path.at(all[0].path.length + s) : s > t.path.length ? all[2].path.at(s - t.path.length) : t.path.at(s))
    const middle = t.path.at(t.path.length / 2), others = [...this.net.around(middle.x, middle.z, t.path.length / 2 + length)].filter((l) => l !== t.from && l !== t.to)
    let free = true
    for (let s = -length / 2; free && s < t.path.length + length / 2; s += 1.2) {
      const f = point(s + axle), b = point(s - axle), l = Math.hypot(f.x - b.x, f.z - b.z) || 1, dx = (f.x - b.x) / l, dz = (f.z - b.z) / l
      for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const e of [-1, 1]) {
        const x = (f.x + b.x) / 2 + dx * u * length - (dz * e * width) / 2, z = (f.z + b.z) / 2 + dz * u * length + (dx * e * width) / 2
        if (others.some((o) => { const n = o.path.near(x, z); return n.d < 1.05 && n.s > 0.2 && n.s < o.path.length - o.stop - 0.2 })) free = false
      }
    }
    this.fits.set(t, free)
    return free
  }
  private plan(c: Car) {
    this.extend(c)
    const top = (t: Track) => (isTurn(t) ? t.to.link.speed : t.link.speed) * c.pace
    let want = top(c.route[0]), gap = Infinity, lead = 0, reason = 0
    const follow = (d: number, v: number, why: number) => { if (d < gap) { gap = d; lead = v; reason = why } }
    const look = 14 + c.v * 3.2, flank = c.length > LONG ? [0, 0.22, -0.22, 0.45, -0.45] : [0, 0.45, -0.45]
    let base = -c.s, turning = 0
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
      // A lane is shared for a moment by whoever is moving into it and by whoever is moving out.
      if (!isTurn(t)) for (const l of t.beside) for (const o of this.on.get(l.id) ?? []) {
        if (o === c || !(o.shift?.from === t || (!i && c.shift?.from === l)) || Math.abs(o.s / l.path.length - 0.5) > 0.5) continue
        const q = t.path.near(o.x, o.z), mine = this.aside(c, 0)
        const apart = c.shift && !i ? Math.hypot(c.x - o.x, c.z - o.z) < (c.length + o.length) / 2 + 30 && 3.3 - Math.hypot(mine.x, mine.z) : q.d
        if (apart !== false && apart < c.half + o.half + 0.3 && (i || q.s > c.s + (c.length + o.length) / 4)) follow(base + q.s - (o.length + c.length) / 2, o.v, 1)
      }
      if (!isTurn(t)) for (const l of t.over) if (!c.route.includes(l)) for (const r of [l, ...l.into]) for (const o of this.on.get(r.id) ?? []) {
        if (o === c) continue
        // At an angle, the bonnet or the tail may be in the way while the middle is not.
        for (const e of flank) {
          const q = t.path.near(o.x - Math.cos(o.heading) * o.length * e, o.z + Math.sin(o.heading) * o.length * e)
          if (q.d < c.half + o.half + (e ? 0 : 0.25) && (i || q.s > c.s + (e ? c.length / 2 : 0))) follow(base + q.s - c.length / 2 - (e ? 0 : o.length / 2), o.v, 1)
        }
      }
      if (isTurn(t)) {
        if (!turning && base < 32 && Math.abs(t.angle) > 0.5) turning = Math.sign(t.angle)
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
          const line = base - t.from.stop - c.length / 2, light = this.signals?.light(t.from)
          // Whoever has booked the junction already carries on; the rest can still stop.
          if (light && light !== 'green') { follow(line + GAP - 0.6, 0, 5); break }
          if (line < 5 + (c.v * c.v) / (2 * BRAKE) + c.v * 0.6 && this.free(c, t, Math.max(0, line))) this.book(c, t)
          if (!c.claims.includes(t)) { follow(line + GAP - 0.6, 0, 2); break }
        }
      }
      base += t.path.length
    }
    this.watch(c, Math.min(look, 45), (d, v) => follow(d, v, 3))
    const { accel } = SIZES[c.kind], close = Math.max(0.05, gap), wanted = GAP + (reason === 3 ? 3.6 : 0) + Math.max(0, c.v * HEADWAY + (c.v * (c.v - lead)) / (2 * Math.sqrt(accel * BRAKE)))
    let a = accel * (1 - (c.v / Math.max(0.1, want)) ** 4 - (gap < Infinity ? (wanted / close) ** 2 : 0))
    if (gap < 0.4) a = -9
    a = clamp(a, -8.5, accel)
    c.braking = a < -0.6 || c.v < 0.2
    c.v = Math.max(0, c.v + a * dt)
    c.pitch += (clamp(c.v > 0.05 ? -a * 0.007 : 0, -0.02, 0.045) - c.pitch) * 0.09
    if (c.shift && c.shift.run > c.shift.over * 0.6) c.signal = 0
    else if (!c.shift) c.signal = turning
    this.overtake(c, (reason === 1 || reason === 3) && lead > 1 && lead < want - 2.2 && gap < 32 && c.v > 3 ? gap : 0, lead)
    c.waiting = reason === 2 && c.v < 0.4 ? c.waiting + dt : 0
    c.blocked = reason === 3 && c.v < 0.5 && gap < 9 ? c.blocked + dt : Math.max(0, c.blocked - dt * 2)
    if (c.blocked > 2.2) this.avoid(c)
    if (c.blocked > 3.5 && (c.horn -= dt) <= 0) {
      c.horn = 5 + this.rand() * 7
      this.events.push({ kind: 'horn', x: c.x, z: c.z, y: c.y, power: 1 })
    }
  }
  /** First obstacle on the way of the car. */
  private watch(c: Car, look: number, found: (d: number, v: number) => void) {
    for (const b of this.bodies) {
      if (apart(b.y, c.y) || Math.hypot(b.x - c.x, b.z - c.z) > look + b.r + 4) continue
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
    // Side by side in a bend there is no room for a bus and somebody else.
    if (Math.abs(t.angle) > 0.2) for (const l of t.from.beside) for (const o of l.out) for (const q of this.claims.get(o) ?? []) if (Math.max(c.length, q.length) > LONG && q.route[0] !== o.to) return false
    // Somebody stopped between two close junctions may have the tail in this one.
    if (c.waiting < 20) for (const o of this.cars) {
      if (o === c || o.v > 1.5 || o.wreck || o.route[0] === t.from || o.route[0] === t.to || apart(o.y, t.level(o.x, o.z)) || Math.hypot(o.x - c.x, o.z - c.z) > t.path.length + 11 + (o.length + c.length) / 2) continue
      for (let s = 0; s < t.path.length + 5; s += 1.4) {
        const p = s < t.path.length ? t.path.at(s) : t.to.path.at(s - t.path.length)
        if (touch(o, p.x, p.z, c.half + 0.2)) return false
      }
    }
    if (c.waiting < 12 && this.incoming(c, t, line)) return false
    if (c.waiting > 5) return true
    const mine = c.v < 1 ? Math.sqrt(line + t.path.length) + 1.5 : (line + t.path.length + 4) / Math.max(3, c.v)
    for (const o of t.crosses) {
      const { rank } = o.from.link, own = t.from.link.rank
      // Oncoming cars go before a left turn; otherwise, whoever comes from the right.
      const from = side(t, o), first = Math.abs(from) > 2.6 ? t.angle > -0.5 : from < 0
      const light = this.signals?.light(o.from)
      if (light && light !== 'green') continue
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
  /** Whether the machine of the player, if it carries on as it goes, will be on this way at the same time. */
  private incoming(c: Car, t: Turn, line: number) {
    const p = this.player
    if (!p || apart(p.y ?? 0, c.y) || Math.hypot(p.vx, p.vz) < 1.5 || Math.hypot(p.x - c.x, p.z - c.z) > 60) return false
    // Behind, it is the player who has to keep the distance.
    if ((p.x - c.x) * -Math.cos(c.heading) + (p.z - c.z) * Math.sin(c.heading) < -c.length / 2 && Math.cos(c.heading - Math.atan2(p.vz, -p.vx)) > 0.8) return false
    const until = Math.min(5, (line + t.path.length + c.length) / Math.max(3, c.v) + 0.8)
    for (let s = 0; s <= until; s += 0.35) if (t.path.near(p.x + p.vx * s, p.z + p.vz * s).d < p.radius + c.half + 0.5) return true
    return false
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
      c.left.delete(t)
    }
  }
  booked(t: Turn) { return !!this.claims.get(t)?.length }
  /** Into the next lane when something stands in this one. */
  private avoid(c: Car) {
    const lane = c.route[0]
    if (isTurn(lane) || c.claims.length || c.shift) return
    for (const to of lane.beside) {
      const s = (c.s / lane.path.length) * to.path.length
      if (to.path.length - s < 12 + c.half || !this.space(c, to, s, 9.5, 11.5)) continue
      if (this.bodies.some((b) => { const n = to.path.near(b.x, b.z); return !apart(b.y, c.y) && n.s > s - 3 && n.s < s + 22 && n.d < b.r + c.half + 0.15 })) continue
      this.move(c, lane, to, s, c.length > LONG ? 11 : 6.5)
      return
    }
  }
  /** Free stretch of a lane around a point, measured from both bumpers. */
  private space(c: Car, to: Lane, s: number, ahead: number, behind: number) {
    return !(this.on.get(to.id) ?? []).some((o) => { const room = (o.length + c.length) / 2; return o.s > s - behind - room && o.s < s + ahead + room })
  }
  private move(c: Car, from: Lane, to: Lane, s: number, over: number) {
    const p = to.path.at(s), list = this.on.get(from.id), i = list?.indexOf(c) ?? -1
    // Nobody else may take the same gap in this very step.
    if (i >= 0) list!.splice(i, 1)
    const l = this.on.get(to.id)
    if (l) l.push(c); else this.on.set(to.id, [c])
    c.signal = Math.sign((c.x - p.x) * -p.dz + (c.z - p.z) * p.dx) * -1
    Object.assign(c, { route: [to], s, last: undefined, blocked: 0, eager: 0, shift: { x: c.x - p.x, z: c.z - p.z, run: 0, over, from } })
  }
  /** Leave a slow vehicle behind: first the indicator, and a moment later the other lane. */
  private overtake(c: Car, gap: number, lead: number) {
    const lane = c.route[0]
    if (!gap || c.shift || c.claims.length || c.length > LONG || isTurn(lane)) { c.eager = Math.max(0, c.eager - dt * 2); return }
    const over = Math.max(9, c.v * 2.3), left = lane.path.length - c.s
    // Near the junction it is too late.
    const to = left < over + 26 || gap < (c.v - lead) * 2.6 + 3 ? undefined : lane.beside.find((l) => {
      const s = (c.s / lane.path.length) * l.path.length
      return (this.on.get(l.id) ?? []).every((o) => {
        const d = Math.abs(o.s - s) - (o.length + c.length) / 2
        return d > (o.s > s ? 5 + Math.max(0, c.v - o.v) * 2.6 : 6 + Math.max(0, o.v - c.v) * 3)
      }) && !this.bodies.some((b) => { const n = l.path.near(b.x, b.z); return !apart(b.y, c.y) && n.s > s - 14 && n.s < s + over + 24 && n.d < b.r + c.half + 0.4 })
    })
    if (!to) { c.eager = Math.max(0, c.eager - dt * 2); return }
    c.eager += dt
    const s = (c.s / lane.path.length) * to.path.length, p = to.path.at(s)
    c.signal = Math.sign((c.x - p.x) * -p.dz + (c.z - p.z) * p.dx) * -1
    if (c.eager > 1.4) this.move(c, lane, to, s, over)
  }
  private aside(c: Car, ahead: number) {
    if (!c.shift) return { x: 0, z: 0 }
    const t = clamp((c.shift.run + ahead) / c.shift.over, 0, 1), k = 1 - t * t * (3 - 2 * t)
    return { x: c.shift.x * k, z: c.shift.z * k }
  }
  private advance(c: Car) {
    c.s += c.v * dt
    c.run += c.v * dt
    if (c.shift && (c.shift.run += c.v * dt) > c.shift.over + 2.5) c.shift = undefined
    while (c.s > c.route[0].path.length) {
      c.s -= c.route[0].path.length
      c.last = c.route.shift()!
      if (isTurn(c.last)) c.left.set(c.last, c.run - c.s)
      if (c.route.length < 2) this.extend(c)
    }
    // The tail has to be out as well, which takes a bus more than one short street.
    if (c.claims.length) this.release(c, c.claims.filter((t) => !c.route.includes(t) && c.run - (c.left.get(t) ?? -Infinity) > c.length / 2 + 0.6 && (c.route[0] !== t.to || !t.tight)))
    this.pose(c)
  }
  /** The body follows both axles, not a single point. */
  private pose(c: Car) {
    const point = (d: number) => {
      let s = c.s + d, t = c.route[0]
      if (s < 0 && c.last) { t = c.last; s += t.path.length } else if (s > t.path.length && c.route[1]) { s -= t.path.length; t = c.route[1] }
      const p = t.path.at(s), a = this.aside(c, d)
      return { x: p.x + a.x, z: p.z + a.z, y: t.level(p.x, p.z) }
    }
    const axle = c.length * 0.3, f = point(axle), r = point(-axle)
    c.x = (f.x + r.x) / 2; c.z = (f.z + r.z) / 2; c.y = (f.y + r.y) / 2
    c.slope = Math.atan2(f.y - r.y, axle * 2)
    const was = c.heading, ds = c.v * dt
    c.heading = Math.atan2(f.z - r.z, r.x - f.x)
    if (ds < 0.004) { c.roll *= 0.94; return }
    // Radians per metre, positive to the left. Cars lean outwards; motorbikes, into the bend.
    const bend = clamp(wrap(c.heading - was) / ds, -0.3, 0.3), pull = bend * c.v * c.v
    c.turn += (Math.atan(axle * 2 * bend) - c.turn) * 0.2
    c.roll += ((c.kind === 'moto' ? clamp(Math.atan(pull / 9.8), -0.6, 0.6) : clamp(-pull * 0.011, -0.05, 0.05)) - c.roll) * 0.1
  }

  private spawn(at: { x: number; z: number }, seen: (x: number, z: number, y?: number) => boolean, least: number) {
    const lanes = [...this.net.around(at.x, at.z, FAR)]
    if (!lanes.length) return
    let pick = this.rand() * 100
    const kind = KINDS.find((k) => (pick -= SIZES[k].share) < 0) ?? 'compact', { length, mass } = SIZES[kind], long = length > LONG
    for (let i = 0; i < 24; i++) {
      const lane: Lane = lanes[Math.floor(this.rand() * lanes.length)]
      if (lane.path.length < length + 10 || !lane.out.length || this.rand() * 4 > lane.link.rank + 0.6 || (long && lane.link.rank < (mass > 10 ? 3 : 2))) continue
      const s = length / 2 + 3 + this.rand() * (lane.path.length - length - 6.5), p = lane.path.at(s), d = Math.hypot(p.x - at.x, p.z - at.z), y = lane.level(p.x, p.z)
      if (d < least + (long ? 4 : 0) || d > FAR || seen(p.x, p.z, y)) continue
      if (this.cars.some((o) => !apart(o.y, y) && Math.hypot(o.x - p.x, o.z - p.z) < 7.5 + (o.length + length) / 2) || this.bodies.some((b) => !apart(b.y, y) && Math.hypot(b.x - p.x, b.z - p.z) < b.r + 10 + length / 2)) continue
      const car = this.make(kind, lane, s, long)
      this.extend(car)
      if (long && car.route.some((t) => isTurn(t) && !this.roomy(t))) continue
      this.pose(car)
      this.cars.push(car)
      return
    }
  }
  private make(kind: Kind, lane: Lane, s: number, long = false): Car {
    const { length, width } = SIZES[kind], p = lane.path.at(s)
    return {
      id: ++this.ids, kind, paint: this.colour(kind), length, half: width / 2,
      route: [lane], s, v: lane.link.speed * 0.5, pace: (long ? 0.74 : kind === 'moto' ? 0.92 : 0.82) + this.rand() * 0.2, braking: false, claims: [], left: new Map(), waiting: 0, blocked: 0, horn: 0,
      eager: 0, signal: 0, x: p.x, z: p.z, y: lane.level(p.x, p.z), slope: 0, heading: Math.atan2(p.dz, -p.dx), run: 0, turn: 0, roll: 0, pitch: 0, damage: 0, burnt: 0,
    }
  }
  /** A car of a given kind on its way from out of sight, some streets away. */
  dispatch(kind: Kind, at: { x: number; z: number }, seen: (x: number, z: number, y?: number) => boolean) {
    const lanes = [...this.net.around(at.x, at.z, 200)].filter((l) => l.path.length > 14 && l.out.length && l.link.rank < 5)
    for (let i = 0; i < 40 && lanes.length; i++) {
      const lane = lanes[Math.floor(this.rand() * lanes.length)], s = 5 + this.rand() * (lane.path.length - 10), p = lane.path.at(s), d = Math.hypot(p.x - at.x, p.z - at.z), y = lane.level(p.x, p.z)
      if (d < 70 || d > 210 || seen(p.x, p.z, y) || this.cars.some((o) => !apart(o.y, y) && Math.hypot(o.x - p.x, o.z - p.z) < 9 + o.length / 2)) continue
      const car = this.make(kind, lane, s)
      this.extend(car)
      this.pose(car)
      this.cars.push(car)
      return car
    }
  }
  /** From now on this car goes where `steer` takes it, and the rest see it as an obstacle that moves. */
  enlist(c: Car, steer: () => void) {
    this.release(c)
    c.shift = undefined
    c.signal = c.waiting = c.blocked = 0
    c.steer = steer
  }
  /** Back to an ordinary lane, smoothly if there is one beside it, or gone if nobody is looking. */
  discharge(c: Car, seen: (x: number, z: number, y?: number) => boolean) {
    const { link, s, d } = this.net.nearest(c.x, c.z, c.heading, 20, c.y), lane = this.net.of[link]?.reduce((a, b) => (b.path.near(c.x, c.z).d < a.path.near(c.x, c.z).d ? b : a))
    const p = lane?.path.at(clamp(s, 0, lane.path.length))
    if (lane && p && d < 6 && lane.path.near(c.x, c.z).d < 1.6 && lane.out.length && s > 3 && s < lane.path.length - 6 && Math.abs(wrap(Math.atan2(p.dz, -p.dx) - c.heading)) < 0.35 && c.v >= 0) {
      const at = lane.path.near(c.x, c.z).s, q = lane.path.at(at)
      if (this.space(c, lane, at, 3, 3)) {
        Object.assign(c, { steer: undefined, route: [lane], last: undefined, s: at, shift: { x: c.x - q.x, z: c.z - q.z, run: 0, over: 14, from: lane } })
        return true
      }
    }
    if (seen(c.x, c.z, c.y)) return false
    this.cars.splice(this.cars.indexOf(c), 1)
    return true
  }
  /** Out of walls, if it is in one. */
  unwedge(c: Car) {
    for (const p of discs(c)) { const q = this.solid?.(p.x, p.z, p.r - 0.05, c.y); if (q) { c.x += q[0] - p.x; c.z += q[1] - p.z } }
    this.settle(c)
  }
  /** Off the lanes, a car stands on whatever ground there is. */
  private settle(c: Car) {
    if (!this.floor) return
    const dx = -Math.cos(c.heading) * c.length * 0.3, dz = Math.sin(c.heading) * c.length * 0.3, f = this.floor(c.x + dx, c.z + dz, c.y + 1.2), r = this.floor(c.x - dx, c.z - dz, c.y + 1.2)
    // Keep positive levels on the viaduct, ignoring kerbs and platforms elsewhere.
    const deck = this.net.bridge?.height(c.x, c.z, c.y + 1.2)
    c.y = deck ?? Math.min(0, (f + r) / 2)
    const rise = deck === undefined ? Math.min(0, f) - Math.min(0, r) : f - r
    c.slope = Math.abs(f - r) < c.length * 0.2 ? Math.atan2(rise, c.length * 0.6) : 0
  }
  /** Taxis and patrols are white and city buses red; most vans are white too. */
  private colour(kind: Kind) {
    const n = this.rand()
    if (kind === 'taxi' || kind === 'police') return 0xf1f2f0
    if (kind === 'bus') return 0xc02027
    if ((kind === 'van' || kind === 'truck') && n < 0.65) return 0xe9ebea
    return paints[Math.floor(this.rand() * paints.length)]
  }
  private retire(at: { x: number; z: number }, seen: (x: number, z: number, y?: number) => boolean) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i], d = Math.hypot(c.x - at.x, c.z - at.z)
      if (c.steer && !c.wreck) continue
      const done = d > LEAVE || (c.wreck ? c.wreck.age > 40 : c.blocked > 14 || c.waiting > 40)
      if (!done || (d < 420 && seen(c.x, c.z, c.y))) continue
      this.release(c)
      this.cars.splice(i, 1)
    }
  }

  private wreck(c: Car, vx: number, vz: number, spin: number, at?: { x: number; z: number }) {
    if (!c.wreck) {
      this.release(c)
      c.wreck = { vx: -Math.cos(c.heading) * c.v, vz: Math.sin(c.heading) * c.v, spin: 0, age: 0 }
      c.v = 0
      c.braking = false
      c.shift = undefined
      c.signal = 0
      c.pitch = c.roll = 0
    }
    if (at) this.hurt(c, at.x, at.z, Math.hypot(vx, vz))
    c.wreck.vx += vx; c.wreck.vz += vz; c.wreck.spin = clamp(c.wreck.spin + spin, -4, 4)
  }
  /** The bodywork keeps the deepest dent. `power` is the change of speed, in metres per second. */
  private hurt(c: Car, x: number, z: number, power: number) {
    if (power < 1) return
    const dx = x - c.x, dz = z - c.z, cos = Math.cos(c.heading), sin = Math.sin(c.heading), depth = clamp(power * 0.055, 0.05, 0.6)
    if (!c.dent || depth >= c.dent.depth) c.dent = { x: clamp(dx * cos - dz * sin, -c.length / 2, c.length / 2), z: clamp(dx * sin + dz * cos, -c.half, c.half), depth }
    c.damage = Math.min(1, c.damage + power * 0.055)
  }
  private slide(c: Car) {
    const w = c.wreck!, v = Math.hypot(w.vx, w.vz), k = Math.max(0, 1 - (6.5 * dt) / Math.max(0.01, v))
    w.age += dt
    if (c.damage > 0.5 && w.age < 45 && Math.floor(w.age / 0.22) !== Math.floor((w.age - dt) / 0.22)) {
      const nose = c.length / 2 - 0.7
      this.events.push({ kind: 'smoke', x: c.x - Math.cos(c.heading) * nose, z: c.z + Math.sin(c.heading) * nose, y: c.y, power: Math.max(c.damage, c.burnt) })
    }
    w.vx *= k; w.vz *= k
    w.spin *= Math.max(0, 1 - 2.4 * dt)
    if (v < 0.05 && Math.abs(w.spin) < 0.05) { w.vx = w.vz = w.spin = 0; return }
    c.x += w.vx * dt; c.z += w.vz * dt
    c.heading = wrap(c.heading + w.spin * dt)
    c.run += -(w.vx * Math.cos(c.heading) - w.vz * Math.sin(c.heading)) * dt
    this.settle(c)
    for (const p of discs(c)) {
      const free = this.solid?.(p.x, p.z, p.r - 0.05, c.y)
      if (!free) continue
      const x = free[0] - p.x, z = free[1] - p.z, l = Math.hypot(x, z) || 1, into = Math.min(0, (w.vx * x + w.vz * z) / l)
      if (into < -2) this.hurt(c, p.x - (x / l) * p.r, p.z - (z / l) * p.r, -into)
      c.x += x; c.z += z
      w.vx -= (into * 1.3 * x) / l; w.vz -= (into * 1.3 * z) / l
    }
    // One crash may lead to another.
    for (const o of this.cars) {
      if (o === c || apart(o.y, c.y) || Math.hypot(o.x - c.x, o.z - c.z) > (o.length + c.length) / 2 + 1.5) continue
      const mine = SIZES[c.kind].mass, share = mine / (mine + SIZES[o.kind].mass)
      for (const p of discs(c)) {
        const hit = touch(o, p.x, p.z, p.r - 0.1)
        if (!hit) continue
        c.x += hit.nx * hit.depth; c.z += hit.nz * hit.depth
        const into = -(w.vx * hit.nx + w.vz * hit.nz)
        if (into < 1) continue
        this.wreck(o, -hit.nx * into * share, -hit.nz * into * share, 0, { x: hit.px, z: hit.pz })
        this.hurt(c, hit.px, hit.pz, into * (1 - share))
        w.vx += hit.nx * into * 1.2 * (1 - share); w.vz += hit.nz * into * 1.2 * (1 - share)
        this.events.push({ kind: 'crash', x: p.x, z: p.z, y: c.y, power: into / 14 })
      }
    }
  }
  private collide(p: Body): Push | undefined {
    const out: Push = { dx: 0, dz: 0, loss: 0 }
    let any = false
    for (const c of this.cars) {
      if (apart(c.y, p.y ?? 0) || Math.hypot(c.x - p.x, c.z - p.z) > p.radius + 6 + c.length / 2) continue
      for (const [x0, z0] of p.circles) {
        const hit = touch(c, x0 + out.dx, z0 + out.dz, p.radius)
        if (!hit) continue
        any = true
        const cv = c.wreck ? [c.wreck.vx, c.wreck.vz] : [-Math.cos(c.heading) * c.v, Math.sin(c.heading) * c.v]
        const into = -((p.vx - cv[0]) * hit.nx + (p.vz - cv[1]) * hit.nz)
        // A heavy machine sweeps cars aside; between cars both give way.
        const own = p.mass ?? OWN, give = own / (own + SIZES[c.kind].mass), share = p.heavy ? 1 : into > 2 || c.wreck ? give : 0
        // A scooter only bounces off, unless it is flung at the other.
        if (p.mass && p.mass < 0.3 && into < 11 && !c.wreck) {
          c.v = Math.min(c.v, 0.5)
          out.loss = Math.max(out.loss, into * 0.95)
          out.dx += hit.nx * hit.depth; out.dz += hit.nz * hit.depth
          if (into > 2) this.events.push({ kind: 'crash', x: hit.px, z: hit.pz, y: c.y, power: clamp(into / 22, 0.05, 0.6) })
          continue
        }
        if (into > 2 || (p.heavy && into > 0)) {
          const k = into * (p.heavy ? 1.15 : 1.2 * give), arm = (hit.px - c.x) * -hit.nz - (hit.pz - c.z) * -hit.nx
          this.wreck(c, -hit.nx * k, -hit.nz * k, clamp((-arm * k * 0.88) / c.length, -3, 3), { x: hit.px, z: hit.pz })
          if (!p.heavy) out.loss = Math.max(out.loss, into * 1.1 * (1 - give))
          if (into > 2) this.events.push({ kind: 'crash', x: hit.px, z: hit.pz, y: c.y, power: clamp(into / 14, 0.1, 1) })
        } else if (!c.wreck) c.v = Math.min(c.v, 0.5)
        if (c.wreck) { c.x -= hit.nx * hit.depth * share; c.z -= hit.nz * hit.depth * share }
        if (!p.heavy) { out.dx += hit.nx * hit.depth * (1 - share); out.dz += hit.nz * hit.depth * (1 - share) }
      }
    }
    return any ? out : undefined
  }
  /** An explosion throws the cars around it. */
  blast(x: number, z: number, radius: number, energy: number, y = 0) {
    for (const c of this.cars) {
      // The ground between two roads stops it.
      if (apart(c.y, y)) continue
      const d = Math.hypot(c.x - x, c.z - z) || 1, k = 1 - d / (radius + 2.5)
      if (k <= 0) continue
      const push = (k * (4 + energy * 4)) / Math.max(0.8, Math.sqrt(SIZES[c.kind].mass)), near = c.half / d
      this.wreck(c, ((c.x - x) / d) * push, ((c.z - z) / d) * push, (this.rand() - 0.5) * 6 * k, { x: c.x + (x - c.x) * near, z: c.z + (z - c.z) * near })
      c.burnt = Math.min(1, c.burnt + k * energy * 0.5)
    }
  }
}
/** Angle from one way in to another: positive when the other comes from the right. */
function side(t: Turn, o: Turn) {
  const a = t.from.path.at(t.from.path.length), b = o.from.path.at(o.from.path.length)
  // Whoever comes from the right moves towards our left.
  return Math.atan2(b.dx * a.dz - b.dz * a.dx, a.dx * b.dx + a.dz * b.dz)
}
/** Circles that stand for the outline of a car, from tail to nose. */
export function discs(c: Pick<Car, 'x' | 'z' | 'heading' | 'length' | 'half'>) {
  const r = Math.min(c.half + 0.1, c.length / 2), reach = c.length / 2 - r, n = Math.max(2, Math.ceil((reach * 2) / 2.4) + 1), fx = -Math.cos(c.heading), fz = Math.sin(c.heading)
  return Array.from({ length: n }, (_, i) => { const u = -reach + (2 * reach * i) / (n - 1); return { x: c.x + fx * u, z: c.z + fz * u, r } })
}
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
