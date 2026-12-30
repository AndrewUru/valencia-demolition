import { GAME, clamp, random, type Point } from '../config.ts'
import type { Site } from '../mission/site.ts'

/**
 * Fictional war machines, and the car, which has no weapons. They are data plus one arcade model: no ammunition,
 * ballistics or armour of any real vehicle is reproduced.
 */
export type CraftId = 'tank' | 'turret' | 'heli' | 'car' | 'scooter'
export type Weapon = {
  name: string
  kind: 'shell' | 'round' | 'rocket'
  cooldown: number
  /** Metres per second. */
  speed: number
  energy: number
  /** Relative to the shock radius of the site, so that it suits both small and large buildings. */
  radius: number
  color: number
  spread?: number
  /** Shots released by a single trigger, and the pause between them. */
  salvo?: number
  pace?: number
  homing?: boolean
  /** Sideways offsets of the muzzles, used in turn. */
  muzzles: readonly number[]
}
export type Craft = {
  id: CraftId
  name: string
  about: string
  /** On tracks, in the air or on wheels. */
  mode: 'ground' | 'hover' | 'road'
  speed: number
  reverse: number
  accel: number
  turn: number
  /** Sphere used against standing parts, and the height of its centre. */
  radius: number
  middle: number
  /** Flight levels. */
  low: number
  high: number
  start: number
  climb: number
  /** Joint of the weapon: metres ahead and above, then the length of the barrel. */
  pivot: readonly [number, number]
  barrel: number
  aim: { yaw: number; up: number; down: number; rate: number }
  ram: number
  camera: { distance: number; height: number; eye: readonly [number, number] }
  weapons: readonly Weapon[]
  /** On wheels: metres between the axles and from the middle to the circles of the outline, tonnes, and whether it leans into the bends. */
  wheels?: { base: number; reach: number; mass: number; leans?: boolean }
}
const free = Math.PI * 2
export const CRAFTS: Record<CraftId, Craft> = {
  tank: {
    id: 'tank', name: 'Tanque pesado', about: 'Cañón de gran calibre. Embiste muros.', mode: 'ground',
    speed: 13, reverse: 7, accel: 9, turn: 1, radius: 2.2, middle: 1.7, low: 0, high: 0, start: 0, climb: 0,
    pivot: [0.3, 2.35], barrel: 6.4, aim: { yaw: free, up: 0.85, down: 0.14, rate: 1.7 }, ram: 1.1,
    camera: { distance: 21, height: 0.3, eye: [0.6, 3.5] },
    weapons: [
      { name: 'Cañón', kind: 'shell', cooldown: 1.7, speed: 170, energy: 2.2, radius: 0.9, color: 0xffc46b, muzzles: [0] },
      { name: 'Demoledor', kind: 'shell', cooldown: 8, speed: 120, energy: 3.6, radius: 1.7, color: 0xff7a2e, muzzles: [0] },
    ],
  },
  turret: {
    id: 'turret', name: 'Torreta de asedio', about: 'Cañón rotatorio y salvas de misiles.', mode: 'ground',
    speed: 7, reverse: 5, accel: 5, turn: 0.8, radius: 2.6, middle: 2, low: 0, high: 0, start: 0, climb: 0,
    pivot: [0, 4.3], barrel: 4.6, aim: { yaw: free, up: 1.25, down: 0.3, rate: 3 }, ram: 0.7,
    camera: { distance: 23, height: 0.32, eye: [0.4, 6.4] },
    weapons: [
      { name: 'Rotatorio', kind: 'round', cooldown: 0.085, speed: 230, energy: 0.4, radius: 0.32, color: 0xffd36a, spread: 0.011, muzzles: [0.75, -0.75] },
      { name: 'Salva', kind: 'rocket', cooldown: 7, speed: 70, energy: 1.2, radius: 0.8, color: 0xffa045, salvo: 6, pace: 0.13, homing: true, spread: 0.09, muzzles: [1.9, -1.9] },
    ],
  },
  heli: {
    id: 'heli', name: 'Helicóptero de ataque', about: 'Vuelo estacionario, cohetes y misil guiado.', mode: 'hover',
    speed: 32, reverse: 16, accel: 17, turn: 1.2, radius: 3.6, middle: 0, low: 5, high: 110, start: 34, climb: 13,
    pivot: [1.2, -0.9], barrel: 1.6, aim: { yaw: 1, up: 0.35, down: 1.2, rate: 2.8 }, ram: 0.7,
    camera: { distance: 29, height: 0.28, eye: [4.2, 0.6] },
    weapons: [
      { name: 'Cohetes', kind: 'rocket', cooldown: 0.27, speed: 100, energy: 0.95, radius: 0.6, color: 0xffb04d, spread: 0.014, muzzles: [1.75, -1.75] },
      { name: 'Misil guiado', kind: 'rocket', cooldown: 7, speed: 75, energy: 3.2, radius: 1.4, color: 0xff6a35, homing: true, muzzles: [2.75, -2.75] },
    ],
  },
  car: {
    id: 'car', name: 'Turismo', about: 'Rápido por las calles. No derriba nada.', mode: 'road',
    speed: 38, reverse: 7, accel: 5.4, turn: 0.62, radius: 0.95, middle: 1, low: 0, high: 0, start: 0, climb: 0,
    pivot: [0, 1], barrel: 0, aim: { yaw: 0, up: 0, down: 0, rate: 1 }, ram: 0,
    camera: { distance: 8.6, height: 0.27, eye: [0.35, 1.32] },
    weapons: [], wheels: { base: 2.65, reach: 1.2, mass: 1.4 },
  },
  scooter: {
    id: 'scooter', name: 'Patinete eléctrico', about: 'Lento y ligero. Cabe por cualquier sitio.', mode: 'road',
    speed: 13.9, reverse: 2, accel: 4.2, turn: 0.6, radius: 0.4, middle: 0.9, low: 0, high: 0, start: 0, climb: 0,
    pivot: [0, 1], barrel: 0, aim: { yaw: 0, up: 0, down: 0, rate: 1 }, ram: 0,
    camera: { distance: 5.6, height: 0.3, eye: [0.1, 1.72] },
    weapons: [], wheels: { base: 1.05, reach: 0.4, mass: 0.1, leans: true },
  },
}
export const CRAFT_IDS = Object.keys(CRAFTS) as CraftId[]

export type Pilot = { boost?: boolean; throttle: number; steer: number; strafe: number; lift: number; fire: boolean; special: boolean }
export const idle: Pilot = { throttle: 0, steer: 0, strafe: 0, lift: 0, fire: false, special: false }
export type Shot = { weapon: Weapon; at: Point; v: Point; life: number; target?: Point; dead: boolean }
/** What the machines need to know about the world. The simulation provides it. */
export type Field = {
  ray: (from: Point, dir: Point, max: number) => { distance: number; part?: number } | undefined
  /** Standing part touched by a sphere. */
  touch: (at: Point, radius: number) => number | undefined
  /** Top of the ground or rubble under a point, looking down from the given height. */
  height: (x: number, z: number, from: number) => number
  /** Nearest free place for a round body whose underside is at `low`, if the city or its limits are in the way. */
  push?: (x: number, z: number, radius: number, low: number) => { x: number; z: number } | undefined
  explode: (at: Point, dir: Point, weapon: { energy: number; radius: number; kind: Weapon['kind'] | 'ram'; color: number }, part?: number) => void
}
const dt = GAME.step
const approach = (v: number, to: number, rate: number) => v + clamp(to - v, -rate * dt, rate * dt)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Yaw 0 looks along -x, as every other machine of the game. */
const ahead = (yaw: number, pitch = 0): Point => ({
  x: -Math.cos(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.sin(yaw) * Math.cos(pitch),
})

export class Arsenal {
  craft?: Craft
  x = 0
  y = 0
  z = 0
  heading = 0
  speed = 0
  side = 0
  rise = 0
  angular = 0
  bank = 0
  /** Nose up, following the slope of the ground, and level of the ground under an aircraft. */
  tilt = 0
  below = 0
  /** Barrel relative to the hull. */
  yaw = 0
  pitch = 0
  aim?: Point
  /** The barrel already points at the aim, or as close as it can turn. */
  ready = false
  /** The aim is within the arc of fire. */
  reachable = true
  blocked = false
  shots: Shot[] = []
  timers = [0, 0]
  fired: Weapon[] = []
  count = 0
  /** Improves the top speed of whatever is on wheels. */
  tuned = 1
  /** Angle of the front wheels, and speed lost in the last knock against something solid. */
  wheel = 0
  bump = 0
  leftTrack = 0
  rightTrack = 0
  private pending = [0, 0]
  private queue: { weapon: Weapon; left: number; wait: number } | undefined
  private barrel = 0
  private ramming = 0
  private rand = random(5150)
  private places = new Map<CraftId, { x: number; y: number; z: number; heading: number }>()
  private home: { x: number; z: number }

  private field: Field
  constructor(site: Site, field: Field, front = Infinity) {
    this.field = field
    // Close enough to the front of the structure for the camera to clear what lies behind.
    const crane = site.rig.startX ?? site.rig.machineX
    this.home = { x: Math.min(crane, front + 24), z: 0 }
  }
  get active() { return !!this.craft }
  get altitude() { return Math.max(0, this.y) }
  get pivot(): Point {
    const [f, up] = this.craft!.pivot, d = ahead(this.heading)
    return { x: this.x + d.x * f, y: this.y + up, z: this.z + d.z * f }
  }

  select(id?: CraftId) {
    if (this.craft) this.places.set(this.craft.id, { x: this.x, y: this.y, z: this.z, heading: this.heading })
    this.craft = id && CRAFTS[id]
    this.halt()
    this.yaw = this.pitch = this.bank = this.tilt = this.below = 0
    this.timers = [0, 0]
    if (!this.craft) return
    const c = this.craft, air = c.mode === 'hover'
    const place = this.places.get(c.id) ?? {
      x: this.home.x + (air ? 4 : Math.max(0, c.pivot[0] + c.barrel - 6)), y: air ? c.start : 0, z: this.home.z, heading: 0,
    }
    Object.assign(this, place)
  }
  /** Carry on from another copy of these controls, seen from a frame turned by `turn`. */
  adopt(from: Arsenal, move: (p: Point) => Point, turn: number) {
    this.craft = from.craft
    this.halt()
    const { x, y, z } = move(from)
    Object.assign(this, {
      x, y, z, heading: wrap(from.heading + turn), speed: from.speed, side: from.side, rise: from.rise, angular: from.angular,
      bank: from.bank, tuned: from.tuned, tilt: from.tilt, below: from.below, wheel: from.wheel, yaw: from.yaw, pitch: from.pitch, leftTrack: from.leftTrack, rightTrack: from.rightTrack, count: from.count,
      timers: [...from.timers], ready: from.ready, reachable: from.reachable,
    })
    this.aim = from.aim && move(from.aim)
    this.queue = from.queue && { ...from.queue }
    const c = Math.cos(turn), s = Math.sin(turn)
    this.shots = from.shots.map((q) => ({
      ...q, at: move(q.at), target: q.target && move(q.target), v: { x: q.v.x * c + q.v.z * s, y: q.v.y, z: q.v.z * c - q.v.x * s },
    }))
  }
  /** Stop moving and shooting. What is already in the air disappears. */
  halt() {
    this.speed = this.side = this.rise = this.angular = this.wheel = this.bump = 0
    this.shots.length = this.fired.length = 0
    this.pending = [0, 0]
    this.queue = this.aim = undefined
  }
  /** One shot, released as soon as the barrel reaches the aim. */
  trigger(slot: 0 | 1 = 0) {
    if (this.craft?.weapons[slot]) this.pending[slot] = 1.6
  }

  private turnBarrel(c: Craft) {
    const from = this.pivot, to = this.aim
    let yaw = 0, pitch = c.mode === 'ground' ? 0 : -0.12
    this.reachable = true
    if (to) {
      const dx = to.x - from.x, dz = to.z - from.z
      const wantYaw = wrap(Math.atan2(dz, -dx) - this.heading), wantPitch = Math.atan2(to.y - from.y, Math.hypot(dx, dz))
      yaw = clamp(wantYaw, -c.aim.yaw, c.aim.yaw)
      pitch = clamp(wantPitch, -c.aim.down, c.aim.up)
      this.reachable = Math.abs(yaw - wantYaw) < 0.04 && Math.abs(pitch - wantPitch) < 0.06
    }
    const full = c.aim.yaw > Math.PI
    this.yaw = full ? wrap(this.yaw + clamp(wrap(yaw - this.yaw), -c.aim.rate * dt, c.aim.rate * dt)) : approach(this.yaw, yaw, c.aim.rate)
    this.pitch = approach(this.pitch, pitch, c.aim.rate)
    this.ready = Math.abs(wrap(this.yaw - yaw)) < 0.025 && Math.abs(this.pitch - pitch) < 0.025
  }

  private muzzle(weapon: Weapon): Point {
    const c = this.craft!, p = this.pivot, a = this.heading + this.yaw, d = ahead(a, this.pitch)
    const s = weapon.muzzles[this.barrel++ % weapon.muzzles.length]
    return { x: p.x + d.x * c.barrel + s * Math.sin(a), y: p.y + d.y * c.barrel, z: p.z + d.z * c.barrel + s * Math.cos(a) }
  }

  private release(weapon: Weapon) {
    const c = this.craft!
    this.fired.push(weapon)
    this.count++
    const at = this.muzzle(weapon)
    // Muzzles sit beside the joint: aim each one at the point so that shots converge.
    let d = ahead(this.heading + this.yaw, this.pitch)
    if (this.aim && this.reachable) {
      const x = this.aim.x - at.x, y = this.aim.y - at.y, z = this.aim.z - at.z, l = Math.hypot(x, y, z)
      if (l > c.barrel && x * d.x + y * d.y + z * d.z > l * 0.8) d = { x: x / l, y: y / l, z: z / l }
    }
    const s = weapon.spread ?? 0, r = () => (this.rand() - 0.5) * 2 * s * weapon.speed
    this.shots.push({
      weapon, at, dead: false, life: 6, target: weapon.homing && this.aim ? { ...this.aim } : undefined,
      v: { x: d.x * weapon.speed + r(), y: d.y * weapon.speed + (weapon.homing ? Math.abs(r()) : r()), z: d.z * weapon.speed + r() },
    })
  }

  private shoot(c: Craft, input: Pilot) {
    const held = [input.fire, input.special]
    for (const i of [1, 0]) {
      this.timers[i] = Math.max(0, this.timers[i] - dt)
      this.pending[i] = Math.max(0, this.pending[i] - dt)
      const weapon = c.weapons[i]
      if (this.timers[i] > 0 || this.queue || !(held[i] || this.pending[i] > 0)) continue
      if (!this.ready) continue
      this.pending[i] = 0
      this.timers[i] = weapon.cooldown
      this.release(weapon)
      if (weapon.salvo) this.queue = { weapon, left: weapon.salvo - 1, wait: weapon.pace ?? 0.1 }
    }
    if (this.queue && (this.queue.wait -= dt) <= 0) {
      this.release(this.queue.weapon)
      this.queue.wait = this.queue.weapon.pace ?? 0.1
      if (--this.queue.left <= 0) this.queue = undefined
    }
  }

  private fly() {
    for (const s of this.shots) {
      s.life -= dt
      if (s.life <= 0) { s.dead = true; continue }
      const { v, at, weapon } = s
      if (s.target) {
        // Steer towards the target without changing speed.
        const x = s.target.x - at.x, y = s.target.y - at.y, z = s.target.z - at.z, l = Math.hypot(x, y, z)
        if (l < 4) s.target = undefined
        else {
          const k = 1 - Math.exp(-dt * (2 + 90 / l)), w = weapon.speed
          v.x += ((x / l) * w - v.x) * k; v.y += ((y / l) * w - v.y) * k; v.z += ((z / l) * w - v.z) * k
          const n = w / Math.max(1e-6, Math.hypot(v.x, v.y, v.z))
          v.x *= n; v.y *= n; v.z *= n
        }
      }
      const speed = Math.hypot(v.x, v.y, v.z), d = { x: v.x / speed, y: v.y / speed, z: v.z / speed }
      const hit = this.field.ray(at, d, speed * dt)
      const l = hit?.distance ?? speed * dt
      at.x += d.x * l; at.y += d.y * l; at.z += d.z * l
      if (hit) {
        s.dead = true
        this.field.explode({ ...at }, d, weapon, hit.part)
      }
    }
    this.shots = this.shots.filter((s) => !s.dead)
  }

  private move(c: Craft, input: Pilot) {
    const ground = c.mode === 'ground', gear = input.boost ? (ground ? 2.2 : 1.9) : 1, top = c.speed * gear
    const want = input.throttle * (input.throttle > 0 ? top : c.reverse)
    this.speed = approach(this.speed, want, c.accel * (want ? gear : 1.8))
    this.side = approach(this.side, c.mode === 'hover' ? input.strafe * top * 0.6 : 0, c.accel)
    this.blocked = false
    this.angular = approach(this.angular, input.steer * c.turn, c.turn * 4)
    this.heading = wrap(this.heading + this.angular * dt)
    this.bank += (clamp(this.angular / c.turn, -1, 1) * 0.14 - this.bank) * Math.min(1, dt * 4)

    const d = ahead(this.heading), sx = Math.sin(this.heading), sz = Math.cos(this.heading)
    // Q strafes to the left, which is +z when looking along -x.
    let x = this.x + (d.x * this.speed + sx * this.side) * dt, z = this.z + (d.z * this.speed + sz * this.side) * dt, y = this.y
    if (ground) {
      const rubble = this.field.height(x, z, this.y + 2.6)
      y += clamp(rubble - y, -7 * dt, 5 * dt)
      this.rise = 0
    } else {
      this.rise = approach(this.rise, input.lift * c.climb, c.climb * 2.5)
      y = clamp(y + this.rise * dt, c.low, c.high)
      if (y === c.low || y === c.high) this.rise = 0
    }
    // Walls of the city are solid: slide along them, losing speed the more squarely they are met.
    const free = this.field.push?.(x, z, c.radius, y + (ground ? 0.5 : -c.radius * 0.6))
    if (free) {
      const wish = Math.hypot(x - this.x, z - this.z), real = Math.hypot(free.x - this.x, free.z - this.z)
      if (wish > 1e-5) { this.speed *= clamp(real / wish, 0.9, 1); this.side *= clamp(real / wish, 0.9, 1) }
      this.blocked = real < wish * 0.5
      x = free.x; z = free.z
    }
    this.ramming = Math.max(0, this.ramming - dt)
    const here = { x: this.x, y: this.y + c.middle, z: this.z }, next = { x, y: y + c.middle, z }
    const part = this.field.touch(next, c.radius)
    if (part !== undefined) {
      const pace = Math.hypot(this.speed, this.side, this.rise)
      if (this.ramming <= 0 && pace > 0.8) {
        this.ramming = 0.45
        const reach = c.radius / Math.max(0.1, pace), way = { x: (x - this.x) / dt, y: (y - this.y) / dt, z: (z - this.z) / dt }
        const n = Math.hypot(way.x, way.y, way.z) || 1
        this.field.explode({ x: next.x + way.x * reach, y: Math.max(0.3, next.y + way.y * reach), z: next.z + way.z * reach },
          { x: way.x / n, y: way.y / n, z: way.z / n }, { energy: c.ram, radius: 0.45, kind: 'ram', color: 0 }, part)
      }
      // Stop, unless it was already inside.
      if (this.field.touch(here, c.radius) === undefined) {
        this.speed *= -0.15; this.side *= -0.15; this.rise *= -0.15
        this.blocked = true
        x = this.x; y = this.y; z = this.z
      }
    }
    const travelled = (x - this.x) * d.x + (z - this.z) * d.z
    if (ground) this.lean(y - this.y, travelled)
    else this.below = this.field.height(x, z, 0.5)
    this.leftTrack += travelled - this.angular * 1.7 * dt
    this.rightTrack += travelled + this.angular * 1.7 * dt
    this.x = x; this.y = y; this.z = z
  }

  /** On wheels: no turning on the spot, and less lock the faster it goes. */
  private roll(c: Craft, input: Pilot) {
    const v = this.speed, on = input.throttle, { base, reach, leans } = c.wheels!, top = c.speed * (leans ? this.tuned : 1)
    if (on > 0) this.speed = v < 0 ? approach(v, 0, 9) : v + c.accel * (1 - (v / top) ** 2) * dt
    else if (on < 0) this.speed = v > 0.3 ? approach(v, 0, 9.5) : approach(v, -c.reverse, 3)
    else this.speed = approach(v, 0, 1 + Math.abs(v) * 0.05)
    if (input.fire) this.speed = approach(this.speed, 0, 7.5)
    const lock = Math.min(c.turn, Math.atan((base * (input.fire ? 11 : 7.5)) / Math.max(1, v * v)))
    this.wheel = approach(this.wheel, input.steer * lock, Math.abs(input.steer) > 0 ? 1.7 : 3)
    this.wheel = clamp(this.wheel, -lock, lock)
    this.angular = (this.speed * Math.tan(this.wheel)) / base
    let heading = wrap(this.heading + this.angular * dt)
    const pull = this.angular * this.speed
    this.bank += ((leans ? -clamp(Math.atan(pull / 9.8), -0.55, 0.55) : clamp(pull * 0.007, -0.07, 0.07)) - this.bank) * Math.min(1, dt * 6)

    const d = ahead(heading), wish = this.speed * dt
    let x = this.x + d.x * wish, z = this.z + d.z * wish
    const end = (e: number) => {
      const p = { x: x + d.x * reach * e, z: z + d.z * reach * e }
      return this.field.push?.(p.x, p.z, c.radius, this.y + 0.5) ?? p
    }
    const f = end(1), r = end(-1)
    const fx = (f.x + r.x) / 2, fz = (f.z + r.z) / 2
    if (Math.hypot(fx - x, fz - z) > 1e-4) {
      // A wall turns the car along it and takes the speed that went against it.
      const real = (fx - this.x) * d.x + (fz - this.z) * d.z, kept = Math.abs(wish) > 1e-5 ? clamp(real / wish, 0, 1) : 1
      x = fx; z = fz
      heading = Math.atan2(f.z - r.z, r.x - f.x)
      this.knock(this.speed * (1 - kept))
      this.speed *= Math.min(kept, 0.995)
    }
    const ground = this.field.height(x, z, this.y + 2.2), solid = (px: number, pz: number, h: { x: number; z: number }) =>
      [1, -1].some((e) => this.field.touch({ x: px + h.x * reach * e, y: this.y + c.middle + 0.15, z: pz + h.z * reach * e }, c.radius) !== undefined)
    this.blocked = false
    // Kerbs are nothing; rubble and monuments stop it, unless it is already among them.
    if (ground > this.y + 0.4 || (solid(x, z, ahead(heading)) && !solid(this.x, this.z, ahead(this.heading)))) {
      this.knock(this.speed)
      this.speed *= -0.18
      this.blocked = true
      return
    }
    const rise = clamp(ground - this.y, -6 * dt, 5 * dt)
    this.y += rise
    this.lean(rise, this.speed * dt)
    this.leftTrack += this.speed * dt; this.rightTrack = this.leftTrack
    this.x = x; this.z = z; this.heading = heading
  }
  /** Follow the slope that has just been climbed or descended. */
  private lean(rise: number, run: number) {
    if (Math.abs(run) > 0.004) this.tilt += (clamp(rise / run, -0.28, 0.28) - this.tilt) * Math.min(1, dt * 7)
  }
  private knock(loss: number) { if (Math.abs(loss) > 2.5) this.bump = Math.max(this.bump, Math.abs(loss)) }

  step(input: Pilot = idle, piloted = true) {
    this.fired.length = 0
    this.bump = 0
    const c = this.craft
    if (!c) return
    if (piloted && c.mode === 'road') this.roll(c, input)
    else if (piloted) {
      this.move(c, input)
      this.turnBarrel(c)
      this.shoot(c, input)
    }
    this.fly()
  }
}
