import { GAME, clamp, random } from '../config.ts'
import { apart } from '../geo/profile.ts'
import { Path, wrap, type Network } from './network.ts'
import { discs, touch, type Car, type Traffic } from './traffic.ts'

const dt = GAME.step
/** By level of search: cars sent, their speed and the seconds out of sight that end the search. */
const UNITS = [0, 1, 2, 4], PACE = [0, 15.5, 19, 25], FORGET = [0, 9, 14, 20]
const SIGHT = 85, ARREST = 7.5
export type Suspect = { x: number; z: number; speed: number; heading: number; hidden: boolean; y?: number }
type Unit = { way?: Path; along: number; due: number; stuck: number; back: number; lat: number; sees: boolean; look: number; roam?: { x: number; z: number; y: number } }

/**
 * Patrols and searches. A patrol is one more car of the traffic until it has a
 * reason to follow the player. It then drives by itself: along the streets while
 * it is far, and straight at the player when it has him in sight.
 */
export class Police {
  level = 0
  /** Seconds since anybody saw the player. */
  unseen = 0
  /** Progress of an arrest, from 0 to 1. */
  arrest = 0
  events: { kind: 'wanted' | 'lost' | 'busted'; why?: string }[] = []
  readonly units = new Map<Car, Unit>()
  private traffic: Traffic
  private net: Network
  private sight: (ax: number, az: number, bx: number, bz: number, ay?: number, by?: number) => boolean
  private last = { x: 0, z: 0, y: 0 }
  /** Whether anybody has set eyes on the player in this search. */
  private met = false
  private send = 0
  private check = 0
  private fast = 0
  private grace = 0
  private rammed = 0
  private street = -1
  private rand: () => number
  constructor(traffic: Traffic, net: Network, sight: Police['sight'], seed = 13) {
    this.traffic = traffic
    this.net = net
    this.sight = sight
    this.rand = random(seed)
  }
  /** From 0 to 1, how close the player is to being forgotten. */
  get cold() { return this.level ? !this.met && this.unseen < 22 ? 0 : clamp((this.unseen - (this.met ? 0 : 22)) / FORGET[this.level], 0, 1) : 0 }

  raise(level: number, why?: string) {
    if (level <= this.level) { this.unseen = 0; return }
    this.level = Math.min(3, level)
    this.unseen = 0
    this.send = 0.5
    this.met = false
    this.events.push({ kind: 'wanted', why })
  }
  /** Everybody goes back to their patrol. */
  clear() {
    this.level = this.unseen = this.arrest = this.rammed = 0
    this.grace = 6
  }
  reset() {
    this.clear()
    this.units.clear()
    this.events.length = 0
    this.street = -1
  }
  /** `crash` is the hardest knock of the player against another car in this step, in metres per second. */
  step(p: Suspect, visible: (x: number, z: number, y?: number) => boolean, crash = 0) {
    this.grace = Math.max(0, this.grace - dt)
    this.witness(p, crash)
    for (const [c, u] of this.units) {
      if (c.wreck || !this.traffic.cars.includes(c)) {
        this.units.delete(c)
        c.steer = undefined
        // Getting rid of patrols by force makes things worse.
        if (c.wreck && this.level && Math.hypot(c.x - p.x, c.z - p.z) < 12) { this.rammed++; this.raise(Math.min(3, 1 + this.rammed), 'Has dejado fuera de servicio a una patrulla') }
        continue
      }
      if ((u.look -= dt) <= 0) {
        u.look = 0.2
        const d = Math.hypot(c.x - p.x, c.z - p.z)
        u.sees = !p.hidden && d < SIGHT + this.level * 10 && this.sight(c.x, c.z, p.x, p.z, c.y, p.y)
      }
    }
    if (!this.level) {
      for (const [c] of this.units) if (this.traffic.discharge(c, visible)) this.units.delete(c)
      return
    }
    if ([...this.units.values()].some((u) => u.sees)) { this.unseen = 0; this.met = true; this.last = { x: p.x, z: p.z, y: p.y ?? 0 } }
    else {
      this.unseen += dt
      // Until the first patrol gets there, the radio tells where he is.
      if (!this.met && this.unseen < 22) { this.last = { x: p.x, z: p.z, y: p.y ?? 0 } }
      else if (this.unseen > (this.met ? 0 : 22) + FORGET[this.level]) { this.clear(); this.events.push({ kind: 'lost' }); return }
    }
    if ((this.send -= dt) <= 0) {
      this.send = 2
      if (this.units.size < UNITS[this.level]) {
        // The first one already knows where to go.
        if (!this.units.size) this.last = { x: p.x, z: p.z, y: p.y ?? 0 }
        const c = this.traffic.dispatch('police', this.last, visible)
        if (c) this.follow(c)
      }
    }
    const held = [...this.units].some(([c, u]) => u.sees && Math.hypot(c.x - p.x, c.z - p.z) < ARREST) && Math.abs(p.speed) < 1.2
    this.arrest = clamp(this.arrest + (held ? dt / 2.4 : -dt), 0, 1)
    if (this.arrest >= 1) { this.clear(); this.events.push({ kind: 'busted' }) }
  }
  /** Offences only count if a patrol sees them. */
  private witness(p: Suspect, crash: number) {
    const near = () => !this.grace && !p.hidden && this.traffic.cars.some((c) => c.kind === 'police' && !c.wreck && Math.hypot(c.x - p.x, c.z - p.z) < 65 && this.sight(c.x, c.z, p.x, p.z, c.y, p.y) && this.join(c))
    if (crash > 3.5 && near()) this.raise(1, 'Accidente delante de una patrulla')
    if ((this.check -= dt) > 0) return
    this.check = 0.2
    if (p.hidden) { this.street = -1; return }
    const { link, d } = this.net.nearest(p.x, p.z, p.heading, 30, p.y)
    const here = d < 7 ? link : -1, before = this.street
    this.fast = here >= 0 && p.speed > this.net.links[link].speed + 25 / 3.6 ? this.fast + 0.2 : 0
    if (this.fast > 1.4) { this.fast = 0; if (near()) this.raise(1, 'Exceso de velocidad') }
    // Left behind the stop line of a street with a red light.
    if (before >= 0 && here !== before && p.speed > 2.5) {
      const lane = this.net.of[before][0], end = lane.path.at(lane.path.length)
      if (this.traffic.signals?.light(lane) === 'red' && Math.hypot(end.x - p.x, end.z - p.z) < 16 && (p.x - end.x) * end.dx + (p.z - end.z) * end.dz > -2 && near()) this.raise(1, 'Te has saltado un semáforo')
    }
    this.street = here
  }
  /** A patrol that saw it joins the search. Always true, so that it can end a condition. */
  private join(c: Car) { if (!this.units.has(c)) this.follow(c); return true }
  private follow(c: Car) {
    this.units.set(c, { along: 0, due: 0, stuck: 0, back: 0, lat: 0, sees: false, look: 0 })
    this.traffic.enlist(c, () => this.drive(c))
  }

  /** One step of a patrol in pursuit. */
  private drive(c: Car) {
    const u = this.units.get(c)
    if (!u) { c.v = Math.max(0, c.v - 4 * dt); return }
    const player = this.traffic.suspect, hunting = this.level > 0, target = this.last, d = Math.hypot(target.x - c.x, target.z - c.z)
    const fx = -Math.cos(c.heading), fz = Math.sin(c.heading)
    let aim: { x: number; z: number }, top = PACE[this.level] || 9
    if (hunting && u.sees && d < 34) {
      aim = { x: target.x + (player?.vx ?? 0) * 0.35, z: target.z + (player?.vz ?? 0) * 0.35 }
      u.way = undefined; u.due = 0
    } else {
      if ((u.due -= dt) <= 0) {
        u.due = 1.2 + this.rand() * 0.5
        // At the last place where he was seen, it looks around.
        if (!hunting || (!u.sees && d < 22)) u.roam ??= this.somewhere(target)
        else if (u.sees) u.roam = undefined
        if (u.roam && Math.hypot(u.roam.x - c.x, u.roam.z - c.z) < 20) u.roam = this.somewhere(target)
        const to = u.roam ?? target, a = this.net.nearest(c.x, c.z, c.heading, 80, c.y), b = this.net.nearest(to.x, to.z, undefined, 120, to.y)
        const way = a.d < 80 && b.d < 120 ? this.net.route(a, b) : undefined
        u.way = way && way.points.length > 1 ? new Path(way.points) : undefined
        u.along = 0
      }
      if (u.way) {
        u.along = Math.max(u.along, new Path(u.way.cut(u.along, Math.min(u.way.length, u.along + 30) + 0.1)).near(c.x, c.z).s + u.along)
        const q = u.way.at(Math.min(u.way.length, u.along + 5 + c.v * 0.55))
        aim = { x: q.x, z: q.z }
        for (const b of u.way.slow) if (b.s > u.along - 1 && b.s < u.along + 40) top = Math.min(top, Math.sqrt((b.v * 1.25) ** 2 + 2 * 5 * Math.max(0, b.s - u.along - 3)))
      } else { aim = target; top = Math.min(top, 7) }
    }
    if (hunting && player) {
      // Beside a slow player it stops; behind a fast one it keeps close without running him over.
      const x = player.x - c.x, z = player.z - c.z, l = Math.hypot(x, z) || 1, ahead = (x * fx + z * fz) / l
      if (l < 45 && ahead > 0.5) top = Math.min(top, Math.max(0, (player.vx * x + player.vz * z) / l) + Math.sqrt(2 * 5 * Math.max(0, l - 5.8)))
    }
    // Pass on the side with room.
    const others = this.traffic.cars.filter((o) => o !== c && !apart(o.y, c.y) && Math.hypot(o.x - c.x, o.z - c.z) < 9 + c.v * 1.5)
    let best = 0, room = -1
    for (const lat of [0, u.lat, 2.6, -2.6, 4, -4]) {
      let free = 60
      for (const o of others) {
        const a = (o.x - c.x) * fx + (o.z - c.z) * fz, w = -(o.x - c.x) * fz + (o.z - c.z) * fx
        if (a > 0 && Math.abs(w - lat) < c.half + o.half + 0.45) free = Math.min(free, a - (c.length + o.length) / 2)
      }
      if (free > room + 4) { room = free; best = lat }
    }
    u.lat = best
    if (room < 50) top = Math.min(top, Math.max(0, (room - 1) * 1.1))
    const dx = aim.x - c.x - fz * best, dz = aim.z - c.z + fx * best, off = wrap(Math.atan2(dz, -dx) - c.heading)
    if (u.back > 0) { u.back -= dt; top = -4 } else top *= 1 - Math.min(0.72, Math.max(0, Math.abs(off) - 0.12) * 0.9)
    const a = clamp(top - c.v, -9 * dt, (this.level > 1 ? 5.5 : 4.2) * dt), was = c.v
    c.v += a
    c.braking = a < -2 * dt
    const lock = Math.min(0.62, Math.atan((2.65 * 9) / Math.max(1, c.v * c.v))), wheel = clamp(off * 1.6, -lock, lock) * Math.sign(c.v || 1)
    c.turn += clamp(wheel - c.turn, -3 * dt, 3 * dt)
    const bend = Math.tan(c.turn) / 2.65
    c.heading = wrap(c.heading + c.v * bend * dt)
    const x = c.x, z = c.z
    c.x += -Math.cos(c.heading) * c.v * dt; c.z += Math.sin(c.heading) * c.v * dt
    this.traffic.unwedge(c)
    // It never drives through anybody. The circles are widened to cover the corners.
    for (const o of others) for (const q of discs(c)) {
      const hit = touch(o, q.x, q.z, q.r + 0.28)
      if (hit) { c.x += hit.nx * hit.depth; c.z += hit.nz * hit.depth; c.v *= 0.9 }
    }
    const moved = Math.hypot(c.x - x, c.z - z)
    if (moved < Math.abs(c.v) * dt * 0.4) c.v *= 0.7
    c.run += Math.sign(c.v) * moved
    c.pitch += (clamp(-(c.v - was) / dt * 0.007, -0.02, 0.045) - c.pitch) * 0.1
    c.roll += (clamp(-bend * c.v * c.v * 0.011, -0.05, 0.05) - c.roll) * 0.1
    // Stuck behind something: back a little and try another way; far from sight, leave it to a colleague.
    const waiting = hunting && u.sees && d < 12
    u.stuck = !waiting && Math.abs(c.v) < 0.6 ? u.stuck + dt : Math.max(0, u.stuck - dt * 2)
    if (u.stuck > 2.4) { u.stuck = 0.8; u.back = 1.3; u.due = 0 }
  }
  private somewhere(at: { x: number; z: number; y: number }) {
    const lanes = [...this.net.around(at.x, at.z, 110)]
    if (!lanes.length) return at
    const l = lanes[Math.floor(this.rand() * lanes.length)], p = l.path.at(l.path.length / 2)
    return { x: p.x, z: p.z, y: l.level(p.x, p.z) }
  }
}
