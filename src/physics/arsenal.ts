import { GAME, clamp, random, type Point } from '../config.ts'
import type { Site } from '../mission/site.ts'

/**
 * Fictional war machines. They are data plus one arcade model: no ammunition,
 * ballistics or armour of any real vehicle is reproduced.
 */
export type CraftId = 'tank' | 'turret' | 'heli' | 'jet' | 'mech' | 'walker' | 'ufo' | 'star'
export type Weapon = {
  name: string
  kind: 'shell' | 'round' | 'rocket' | 'bolt' | 'bomb' | 'beam' | 'pulse'
  cooldown: number
  /** Metres per second. Beams and pulses arrive at once. */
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
  mode: 'ground' | 'hover' | 'jet'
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
  weapons: readonly [Weapon, Weapon]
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
      { name: 'Cohetes', kind: 'rocket', cooldown: 0.27, speed: 100, energy: 0.95, radius: 0.6, color: 0xffb04d, spread: 0.014, muzzles: [2.4, -2.4] },
      { name: 'Misil guiado', kind: 'rocket', cooldown: 7, speed: 75, energy: 3.2, radius: 1.4, color: 0xff6a35, homing: true, muzzles: [2.9, -2.9] },
    ],
  },
  jet: {
    id: 'jet', name: 'Avión de ataque', about: 'Pasadas rápidas con cañón y bombas.', mode: 'jet',
    speed: 82, reverse: 42, accel: 18, turn: 0.72, radius: 4, middle: 0, low: 14, high: 190, start: 70, climb: 26,
    pivot: [5.6, -0.7], barrel: 2, aim: { yaw: 0.55, up: 0.35, down: 0.9, rate: 4 }, ram: 2.2,
    camera: { distance: 35, height: 0.2, eye: [4.6, 1.1] },
    weapons: [
      { name: 'Cañón', kind: 'round', cooldown: 0.07, speed: 260, energy: 0.5, radius: 0.36, color: 0xffdf80, spread: 0.009, muzzles: [0.25, -0.25] },
      { name: 'Bombas', kind: 'bomb', cooldown: 5, speed: 0, energy: 2.4, radius: 1.25, color: 0x5c6468, salvo: 5, pace: 0.16, muzzles: [2, -2, 3.2, -3.2, 0] },
    ],
  },
  mech: {
    id: 'mech', name: 'Robot de guerra', about: 'Bípedo de 13 m con cañones de plasma.', mode: 'ground',
    speed: 10, reverse: 6, accel: 11, turn: 1.4, radius: 3.4, middle: 5.4, low: 0, high: 0, start: 0, climb: 0,
    pivot: [0, 9.2], barrel: 5.4, aim: { yaw: 1.9, up: 1.1, down: 0.8, rate: 2.4 }, ram: 1.7,
    camera: { distance: 33, height: 0.24, eye: [2.6, 11.6] },
    weapons: [
      { name: 'Plasma', kind: 'bolt', cooldown: 0.55, speed: 135, energy: 1.45, radius: 0.75, color: 0x55c8ff, muzzles: [4.1, -4.1] },
      { name: 'Enjambre', kind: 'rocket', cooldown: 8, speed: 62, energy: 0.95, radius: 0.7, color: 0xffa347, salvo: 10, pace: 0.09, homing: true, spread: 0.2, muzzles: [2.3, -2.3, 2.9, -2.9] },
    ],
  },
  walker: {
    id: 'walker', name: 'Caminante acorazado', about: 'Cuatro patas, 20 m de altura y rayo pesado.', mode: 'ground',
    speed: 7.5, reverse: 4, accel: 5, turn: 0.55, radius: 4.6, middle: 9, low: 0, high: 0, start: 0, climb: 0,
    pivot: [9.4, 14.4], barrel: 5.6, aim: { yaw: 0.95, up: 0.55, down: 0.75, rate: 1.3 }, ram: 2.4,
    camera: { distance: 52, height: 0.24, eye: [12, 16.4] },
    weapons: [
      { name: 'Láser doble', kind: 'bolt', cooldown: 0.42, speed: 210, energy: 1.2, radius: 0.6, color: 0xff4a3d, muzzles: [1.3, -1.3] },
      { name: 'Rayo pesado', kind: 'bolt', cooldown: 8, speed: 230, energy: 4, radius: 1.9, color: 0xff2a55, muzzles: [0] },
    ],
  },
  ufo: {
    id: 'ufo', name: 'Platillo volante', about: 'Rayo tractor que arranca piezas y pulso gravitatorio.', mode: 'hover',
    speed: 46, reverse: 46, accel: 46, turn: 1.8, radius: 5, middle: 0, low: 7, high: 130, start: 72, climb: 26,
    pivot: [0, -1.8], barrel: 0.4, aim: { yaw: free, up: -0.04, down: 1.57, rate: 5 }, ram: 1.2,
    camera: { distance: 38, height: 0.42, eye: [6.5, 0.6] },
    weapons: [
      { name: 'Rayo tractor', kind: 'beam', cooldown: 0.1, speed: 0, energy: 0.34, radius: 0.55, color: 0x7dffc4, muzzles: [0] },
      { name: 'Pulso', kind: 'pulse', cooldown: 7, speed: 0, energy: 2.3, radius: 2.5, color: 0xb07bff, muzzles: [0] },
    ],
  },
  star: {
    id: 'star', name: 'Caza estelar', about: 'Cuatro láseres y torpedo de energía.', mode: 'jet',
    speed: 105, reverse: 28, accel: 45, turn: 1.15, radius: 3.6, middle: 0, low: 8, high: 210, start: 62, climb: 42,
    pivot: [0, -0.1], barrel: 6, aim: { yaw: 0.6, up: 0.5, down: 0.95, rate: 5 }, ram: 2,
    camera: { distance: 31, height: 0.2, eye: [2, 1.5] },
    weapons: [
      { name: 'Láseres', kind: 'bolt', cooldown: 0.13, speed: 270, energy: 0.72, radius: 0.45, color: 0x6dff5a, muzzles: [4.6, -4.6, 4.4, -4.4] },
      { name: 'Torpedo', kind: 'bolt', cooldown: 6, speed: 95, energy: 4, radius: 1.8, color: 0x5fd0ff, homing: true, muzzles: [0] },
    ],
  },
}
export const CRAFT_IDS = Object.keys(CRAFTS) as CraftId[]

export type Pilot = { throttle: number; steer: number; strafe: number; lift: number; fire: boolean; special: boolean }
export const idle: Pilot = { throttle: 0, steer: 0, strafe: 0, lift: 0, fire: false, special: false }
export type Shot = { weapon: Weapon; at: Point; v: Point; life: number; target?: Point; dead: boolean }
/** What the machines need to know about the world. The simulation provides it. */
export type Field = {
  ray: (from: Point, dir: Point, max: number) => { distance: number; part?: number } | undefined
  /** Standing part touched by a sphere. */
  touch: (at: Point, radius: number) => number | undefined
  /** Top of the ground or rubble under a point, looking down from the given height. */
  height: (x: number, z: number, from: number) => number
  explode: (at: Point, dir: Point, weapon: { energy: number; radius: number; kind: Weapon['kind'] | 'ram'; color: number }, part?: number) => void
  lift: (from: Point, to: Point, radius: number, dt: number) => void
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
  beam?: { from: Point; to: Point }
  fired: Weapon[] = []
  count = 0
  stride = 0
  leftTrack = 0
  rightTrack = 0
  private pending = [0, 0]
  private queue: { weapon: Weapon; left: number; wait: number } | undefined
  private barrel = 0
  private ramming = 0
  private rand = random(5150)
  private places = new Map<CraftId, { x: number; y: number; z: number; heading: number }>()
  private bounds: Record<'ground' | 'air', Site['area']>
  private home: { x: number; z: number }
  /** Aircraft are slower over the small original plot. */
  private pace: number

  private field: Field
  constructor(site: Site, field: Field, front = Infinity) {
    this.field = field
    const a = site.craneArea ?? site.area, wide = site.slabs ? 75 : 150
    const grow = (m: number) => ({ xMin: a.xMin - m, xMax: Math.max(a.xMax, site.rig.machineX) + m, zMin: a.zMin - m, zMax: a.zMax + m })
    this.bounds = { ground: grow(site.slabs ? 0 : 20), air: grow(wide) }
    // Close enough to the front of the structure for the camera to clear what lies behind.
    const crane = site.rig.startX ?? site.rig.machineX
    this.home = { x: site.slabs ? crane : Math.min(crane, front + 24), z: 0 }
    this.pace = site.slabs ? 0.55 : 1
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
    this.yaw = this.pitch = this.bank = 0
    this.timers = [0, 0]
    if (!this.craft) return
    const c = this.craft, air = c.mode !== 'ground'
    const place = this.places.get(c.id) ?? {
      x: this.home.x + (c.mode === 'jet' ? 110 * this.pace : air ? 4 : Math.max(0, c.pivot[0] + c.barrel - 6)), y: air ? c.start * (this.pace < 1 ? 0.5 : 1) : 0, z: this.home.z, heading: 0,
    }
    Object.assign(this, place)
    if (c.mode === 'jet') this.speed = c.reverse * this.pace
  }
  /** Stop moving and shooting. What is already in the air disappears. */
  halt() {
    this.speed = this.side = this.rise = this.angular = 0
    this.shots.length = this.fired.length = 0
    this.pending = [0, 0]
    this.queue = this.beam = this.aim = undefined
  }
  /** One shot, released as soon as the barrel reaches the aim. */
  trigger(slot: 0 | 1 = 0) {
    if (this.craft) this.pending[slot] = 1.6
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
    if (weapon.kind === 'beam' || weapon.kind === 'pulse') return this.ray(weapon)
    const at = this.muzzle(weapon)
    if (weapon.kind === 'bomb') {
      const d = ahead(this.heading), r = () => (this.rand() - 0.5) * 3
      this.shots.push({ weapon, at: { x: at.x, y: this.y - 2, z: at.z }, v: { x: d.x * this.speed + r(), y: this.rise - 4, z: d.z * this.speed + r() }, life: 14, dead: false })
      return
    }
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
  private ray(weapon: Weapon) {
    const from = this.pivot, d = ahead(this.heading + this.yaw, this.pitch)
    const hit = this.field.ray(from, d, 320), l = hit?.distance ?? 320
    const to = { x: from.x + d.x * l, y: from.y + d.y * l, z: from.z + d.z * l }
    if (weapon.kind === 'beam') this.beam = { from, to }
    if (hit) this.field.explode(to, d, weapon, hit.part)
  }

  private shoot(c: Craft, input: Pilot) {
    this.beam = undefined
    const held = [input.fire, input.special]
    for (const i of [1, 0]) {
      this.timers[i] = Math.max(0, this.timers[i] - dt)
      this.pending[i] = Math.max(0, this.pending[i] - dt)
      const weapon = c.weapons[i]
      if (this.timers[i] > 0 || this.queue || !(held[i] || this.pending[i] > 0)) continue
      // Bombs simply drop. Anything else waits for the barrel.
      if (weapon.kind !== 'bomb' && !this.ready) continue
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
    // A held beam stays visible between two of its pulses.
    if (c.weapons[0].kind === 'beam' && this.timers[0] > 0) {
      const from = this.pivot, d = ahead(this.heading + this.yaw, this.pitch), l = this.field.ray(from, d, 320)?.distance ?? 320
      this.beam = { from, to: { x: from.x + d.x * l, y: from.y + d.y * l, z: from.z + d.z * l } }
      this.field.lift(this.beam.from, this.beam.to, 7 * this.pace, dt)
    }
  }

  private fly() {
    for (const s of this.shots) {
      s.life -= dt
      if (s.life <= 0) { s.dead = true; continue }
      const { v, at, weapon } = s
      if (weapon.kind === 'bomb') v.y -= GAME.gravity * 1.6 * dt
      else if (s.target) {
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
    const top = c.speed * this.pace, jet = c.mode === 'jet', ground = c.mode === 'ground', box = this.bounds[ground ? 'ground' : 'air']
    let steer = input.steer
    if (jet) {
      const cruise = c.reverse * this.pace
      this.speed = approach(this.speed, input.throttle > 0 ? top : input.throttle < 0 ? cruise * 0.7 : (top + cruise) / 2, c.accel)
      // Past the edge of the area the aircraft turns back on its own.
      const out = this.x < box.xMin || this.x > box.xMax || this.z < box.zMin || this.z > box.zMax
      if (out) {
        const home = Math.atan2((box.zMin + box.zMax) / 2 - this.z, this.x - (box.xMin + box.xMax) / 2)
        steer = clamp(wrap(home - this.heading) * 2, -1, 1)
      }
      this.blocked = out
    } else {
      const want = input.throttle * (input.throttle > 0 ? top : c.reverse * this.pace)
      this.speed = approach(this.speed, want, c.accel * (want ? 1 : 1.4))
      this.side = approach(this.side, c.mode === 'hover' ? input.strafe * top * 0.6 : 0, c.accel)
      this.blocked = false
    }
    this.angular = approach(this.angular, steer * c.turn, c.turn * 4)
    this.heading = wrap(this.heading + this.angular * dt)
    this.bank += (clamp(this.angular / c.turn, -1, 1) * (jet ? 0.85 : 0.14) - this.bank) * Math.min(1, dt * 4)

    const d = ahead(this.heading), sx = Math.sin(this.heading), sz = Math.cos(this.heading)
    // Q strafes to the left, which is +z when looking along -x.
    let x = this.x + (d.x * this.speed + sx * this.side) * dt, z = this.z + (d.z * this.speed + sz * this.side) * dt, y = this.y
    if (ground) {
      const rubble = this.field.height(x, z, this.y + 2.6)
      y += clamp(rubble - y, -7 * dt, 5 * dt)
      this.rise = 0
    } else {
      this.rise = approach(this.rise, input.lift * c.climb * this.pace, c.climb * 2.5)
      y = clamp(y + this.rise * dt, c.low, c.high)
      if (y === c.low || y === c.high) this.rise = 0
    }
    if (!jet) {
      const cx = clamp(x, box.xMin, box.xMax), cz = clamp(z, box.zMin, box.zMax)
      if (cx !== x || cz !== z) { this.blocked = true; x = cx; z = cz }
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
      // Aeroplanes tear through; the rest stop, unless they were already inside.
      if (!jet && this.field.touch(here, c.radius) === undefined) {
        this.speed *= -0.15; this.side *= -0.15; this.rise *= -0.15
        this.blocked = true
        x = this.x; y = this.y; z = this.z
      }
    }
    const travelled = (x - this.x) * d.x + (z - this.z) * d.z
    this.stride += Math.abs(travelled) + Math.abs(this.angular) * dt * 2.5
    this.leftTrack += travelled - this.angular * 1.7 * dt
    this.rightTrack += travelled + this.angular * 1.7 * dt
    this.x = x; this.y = y; this.z = z
  }

  step(input: Pilot = idle, piloted = true) {
    this.fired.length = 0
    const c = this.craft
    if (!c) return
    if (piloted) {
      this.move(c, input)
      this.turnBarrel(c)
      this.shoot(c, input)
    } else this.beam = undefined
    this.fly()
  }
  /** Where a bomb released now would land. */
  get impactPoint(): Point | undefined {
    if (!this.craft || this.craft.weapons[1].kind !== 'bomb') return
    const g = GAME.gravity * 1.6, v = 4 - this.rise, h = Math.max(0, this.y - 2)
    const t = (-v + Math.sqrt(Math.max(0, v * v + 2 * g * h))) / g, d = ahead(this.heading)
    return { x: this.x + d.x * this.speed * t, y: 0, z: this.z + d.z * this.speed * t }
  }
}
