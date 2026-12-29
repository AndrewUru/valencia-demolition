import R from '@dimforge/rapier3d-compat'
import { Excavator, neutral, type DigDrive } from './excavator.ts'
import { DIGGER, GAME as g, clamp, random, type Point } from '../config.ts'
import { Crane, type Drive } from './crane.ts'
import type { Site } from '../mission/site.ts'
import { Structure, attached, type Part } from './structure.ts'
import { materials, type Substance } from './materials.ts'
import { Arsenal, type CraftId, type Field, type Pilot } from './arsenal.ts'

export type Burst = { at: Point; material: Substance; power: number; hit: boolean; blast?: { size: number; color: number } }
export type ToolId = 'crane' | 'excavator' | CraftId
export type Chip = { body: R.RigidBody; size: Point; material: Substance }
/**
 * What lies beyond a site, in its own coordinates: the city, which cannot be
 * damaged, and the other landmarks, which can.
 */
export type Outside = {
  ray: (from: Point, dir: Point, max: number) => number | undefined
  /** Nearest free place for a round body, or nothing when it already fits. */
  push: (x: number, z: number, radius: number, low: number) => { x: number; z: number } | undefined
  touch: (at: Point, radius: number) => boolean
  height: (x: number, z: number, from: number) => number
  explode: Field['explode']
}
const rest: Drive = { turn: 0, lift: 0, pull: false }
export class Simulation {
  world = new R.World({ x: 0, y: -g.gravity, z: 0 })
  private queue = new R.EventQueue(true)
  private rand = random(814)
  private ids = new Map<number, number>()
  private floor = new Set<number>()
  private hitDelay = 0
  private lastHit: Point = { x: 0, y: 0, z: 0 }
  crane: Crane
  excavator: Excavator
  arsenal: Arsenal
  tool: ToolId = 'crane'
  /** Horizontal direction in which the last impact pushes. The crane works towards -x. */
  private push = { x: -1, z: 0 }
  private awake = 0
  private ticks = 0
  structure: Structure
  bodies: (R.RigidBody | null)[] = []
  chips: Chip[] = []
  bursts: Burst[] = []
  contacts = 0
  private edge: number
  get standingEdge() { return this.edge }

  readonly site: Site
  readonly outside?: Outside
  constructor(site: Site, outside?: Outside) {
    this.site = site
    this.outside = outside
    this.structure = new Structure(site.generate(), site.shock)
    this.edge = Math.max(...this.structure.parts.map((p) => p.pos.x + p.size.x / 2))
    const w = this.world
    w.timestep = g.step
    w.numSolverIterations = 5
    const ground = (d: R.ColliderDesc) => this.floor.add(w.createCollider(d.setFriction(0.84)).handle)
    const pit = site.pit
    ground(R.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5 - (pit?.depth ?? 0), 0))
    for (const ring of pit?.lids ?? []) ground(R.ColliderDesc.convexHull(new Float32Array(ring.flatMap(([x, z]) => [x, 0, z, x, -pit!.depth - 0.5, z])))!)
    for (const s of pit?.solids ?? []) ground(R.ColliderDesc.convexHull(new Float32Array(s.vertices))!)
    this.crane = new Crane(w, site.rig)
    this.excavator = new Excavator(w, site.digger)
    if (outside) this.crane.obstructed = this.excavator.obstructed = (x, z, radius) =>
      !!outside.push(x, z, radius, 0.5) || outside.touch({ x, y: radius + 0.3, z }, radius)
    this.arsenal = new Arsenal(site, this.field, this.edge)
    for (const p of this.structure.parts) {
      const { x, y, z } = p.pos,
        s = p.size
      const b = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z))
      const c = w.createCollider(
        (p.solid && R.ColliderDesc.convexHull(new Float32Array(p.solid.vertices)) ||
          R.ColliderDesc.cuboid(s.x * 0.497, s.y * 0.497, s.z * 0.497))
          .setMass(materials[p.material].mass)
          .setFriction(0.69)
          .setRestitution(0.035)
          .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
        b,
      )
      this.ids.set(c.handle, p.id)
      this.bodies.push(b)
    }
  }

  selectExcavator(on: boolean) {
    this.select(on ? 'excavator' : 'crane')
  }
  /** Only the machine in use has colliders in the world. */
  select(tool: ToolId) {
    if (tool === this.tool) return
    if (this.tool === 'crane' || tool === 'crane') this.crane.enable(tool === 'crane')
    if (this.tool === 'excavator' || tool === 'excavator') this.excavator.enable(tool === 'excavator')
    this.arsenal.select(tool === 'crane' || tool === 'excavator' ? undefined : tool)
    this.tool = tool
    this.hitDelay = 0
  }

  /** Continue with the machine that another site was using. */
  adopt(from: Simulation, move: (p: Point) => Point, turn: number) {
    this.select(from.tool)
    if (from.tool === 'crane') {
      const c = from.crane, p = move({ x: c.x, y: 0, z: c.z }), { speed, leftTrack, rightTrack, strikes } = c
      this.crane.place(p.x, p.z, c.heading + turn, c.angle, c.length)
      Object.assign(this.crane, { speed, leftTrack, rightTrack, strikes })
    } else if (from.tool === 'excavator') {
      const e = from.excavator, p = move({ x: e.x, y: 0, z: e.z }), { boom, elbow, wrist, pose, speed, leftTrack, rightTrack, strikes } = e
      Object.assign(this.excavator, { boom, elbow, wrist, pose, leftTrack, rightTrack, strikes })
      this.excavator.place(p.x, p.z, e.heading + turn, e.slew)
      this.excavator.speed = speed
    } else this.arsenal.adopt(from.arsenal, move, turn)
  }
  /** Position and heading of the machine in use. */
  get driver() {
    const m = this.tool === 'crane' ? this.crane : this.tool === 'excavator' ? this.excavator : this.arsenal
    return { x: m.x, z: m.z, heading: m.heading }
  }
  /** Move the machine in use, to the nearest free spot. */
  place(x: number, z: number, heading: number) {
    const radius = this.tool === 'crane' ? 4.5 * this.site.rig.chassis : this.tool === 'excavator' ? 3 : this.arsenal.craft!.radius + 0.5
    const { craft, y } = this.arsenal, low = craft?.mode === 'hover' ? y - radius : craft ? y + 0.5 : 0.5
    const free = this.outside?.push(x, z, radius, low) ?? { x, z }
    if (this.tool === 'crane') this.crane.place(free.x, free.z, heading)
    else if (this.tool === 'excavator') this.excavator.place(free.x, free.z, heading)
    else Object.assign(this.arsenal, { x: free.x, z: free.z, heading })
  }
  /** Distance to the nearest piece of this site alone. */
  cast(from: Point, dir: Point, max: number) {
    return this.look(from, dir, max)?.timeOfImpact
  }
  touches(at: Point, radius: number) { return this.field.touch(at, radius) !== undefined }
  /** An explosion that started at another site. */
  strike: Field['explode'] = (at, dir, weapon) => this.blast(at, dir, weapon, this.field.touch(at, 0.7))

  /** The city knows its own ground, which is not always at zero; without it, the floor of this site serves. */
  private look(from: Point, dir: Point, max: number) {
    return this.world.castRay(new R.Ray(from, dir), max, true, undefined, undefined, undefined, undefined,
      this.outside ? (c) => !this.floor.has(c.handle) : undefined)
  }
  private field: Field = {
    ray: (from, dir, max) => {
      const hit = this.look(from, dir, max)
      const far = this.outside?.ray(from, dir, hit?.timeOfImpact ?? max)
      if (far !== undefined) return { distance: far }
      if (!hit) return
      const id = this.ids.get(hit.collider.handle)
      return { distance: hit.timeOfImpact, part: id !== undefined && attached(this.structure.parts[id]) ? id : undefined }
    },
    touch: (at, radius) => {
      let id: number | undefined
      this.world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new R.Ball(radius), (c) => {
        const part = this.ids.get(c.handle)
        if (part === undefined || !attached(this.structure.parts[part])) return true
        id = part
        return false
      }, R.QueryFilterFlags.ONLY_FIXED)
      return id
    },
    height: (x, z, from) => {
      const hit = this.look({ x, y: from, z }, { x: 0, y: -1, z: 0 }, Math.max(0, from) + 12)
      // Inside a piece of rubble there is no surface to stand on: stay at the present height.
      const own = !hit ? -Infinity : hit.timeOfImpact === 0 ? from - 2.6 : from - hit.timeOfImpact
      return Math.max(own, this.outside ? this.outside.height(x, z, from) : 0)
    },
    push: (x, z, radius, low) => this.outside?.push(x, z, radius, low),
    explode: (at, dir, weapon, part) => {
      this.blast(at, dir, weapon, part)
      this.outside?.explode(at, dir, weapon)
    },
  }
  private blast(...[at, dir, weapon, part]: Parameters<Field['explode']>) {
    const flat = Math.hypot(dir.x, dir.z), radius = weapon.radius * this.site.shock
    this.lastHit = { ...at }
    this.push = flat > 0.2 ? { x: dir.x / flat, z: dir.z / flat } : { x: -1, z: 0 }
    this.contacts++
    this.structure.impact(part ?? -1, at, weapon.energy, radius)
    const quiet = weapon.kind === 'round' || weapon.kind === 'ram'
    this.bursts.push({
      at: this.lastHit, material: part === undefined ? 'concrete' : this.structure.parts[part].material,
      power: quiet ? 0.5 : 1, hit: !quiet,
      blast: weapon.kind === 'ram' ? undefined : { size: radius * Math.min(1, 0.3 + weapon.energy * 0.12), color: weapon.color },
    })
    if (!quiet) this.shove(at, radius * 1.1, weapon.energy)
  }
  /** First thing seen along a line, skipping what lies in front of the machine. */
  sight(from: Point, dir: Point, skip = 0): Point {
    const at = (d: number) => ({ x: from.x + dir.x * d, y: from.y + dir.y * d, z: from.z + dir.z * d })
    return at(skip + (this.field.ray(at(skip), dir, 700)?.distance ?? 400))
  }
  /** Standing part that suits the machine best: near, ahead and, if possible, holding up others. */
  nearestTarget() {
    const a = this.arsenal, fx = -Math.cos(a.heading), fz = Math.sin(a.heading)
    let best = -1, score = Infinity
    for (const p of this.structure.parts) {
      if (!attached(p)) continue
      const x = p.pos.x - a.x, z = p.pos.z - a.z, d = Math.hypot(x, z) || 1
      const s = d * (1.7 - (x * fx + z * fz) / d) * (p.needed ? 1.5 : 1)
      if (s < score) { score = s; best = p.id }
    }
    return best
  }
  private debris(visit: (b: R.RigidBody) => void) {
    for (const b of this.bodies) if (b?.isDynamic()) visit(b)
    for (const c of this.chips) visit(c.body)
  }
  /** Explosions also throw what has already fallen. */
  private shove(at: Point, radius: number, energy: number) {
    this.debris((b) => {
      const p = b.translation(), x = p.x - at.x, y = p.y - at.y + 1.5, z = p.z - at.z, d = Math.hypot(x, y, z)
      if (d > radius) return
      const k = (1 - d / radius) * (3 + energy * 2.4) / Math.max(1, d), v = b.linvel()
      b.setLinvel({ x: v.x + x * k, y: Math.min(14, v.y + Math.abs(y) * k + energy), z: v.z + z * k }, true)
    })
  }

  /** Front of the standing structure in the strip the crane needs to work in. */
  private laneEdge = (from: number, to: number) => {
    const lo = Math.min(from, to) - 7, hi = Math.max(from, to) + 7
    let front = -Infinity, all = -Infinity
    for (const p of this.structure.parts) {
      if (!attached(p)) continue
      const x = p.pos.x + p.size.x / 2
      all = Math.max(all, x)
      if (p.pos.z + p.size.z / 2 > lo && p.pos.z - p.size.z / 2 < hi) front = Math.max(front, x)
    }
    return front > -Infinity ? front : all > -Infinity ? all : this.edge
  }

  private fragment(p: Part) {
    const rnd = this.rand
    const alongX = p.size.x > p.size.z
    const count = Math.min(3, g.maxChips - this.chips.length)
    if (count <= 0) return false
    for (let i = 0; i < count; i++) {
      const size = { ...p.size }
      const axis = alongX ? 'x' : 'z'
      size[axis] = (size[axis] * 0.93) / count
      size.y *= 0.64 + 0.32 * rnd()
      const a = { ...p.pos }
      a[axis] += (i - (count - 1) / 2) * size[axis] * 1.05
      const b = this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(a.x, a.y, a.z)
          .setLinvel(-rnd() * 3, rnd() * 2, (rnd() - 0.5) * 4)
          .setAngvel({ x: rnd() * 4, y: -rnd() * 4, z: rnd() * 4 }),
      )
      this.world.createCollider(
        R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
          .setMass(materials[p.material].mass / count)
          .setFriction(0.79)
          .setCollisionGroups(0xfffefffe),
        b,
      )
      this.chips.push({ body: b, size, material: p.material })
    }
    return true
  }

  private release(p: Part) {
    const b = this.bodies[p.id]!
    const d = Math.hypot(p.pos.x - this.lastHit.x, p.pos.y - this.lastHit.y, p.pos.z - this.lastHit.z)
    const power = clamp(1 - d / 6, 0.14, 1)
    this.bursts.push({ at: p.pos, material: p.material, power, hit: false })
    // Explosives bring down far more than the crane. Past the budget, small pieces turn to dust.
    const dusted = this.arsenal.active && this.awake > g.maxAwake && Math.max(p.size.x, p.size.y, p.size.z) < 14
    if (dusted) this.bursts.push({ at: p.pos, material: p.material, power: 1, hit: false })
    if (p.crumbles) for (const k of [-0.3, 0.3]) this.bursts.push({ at: { x: p.pos.x, y: p.pos.y + p.size.y * k, z: p.pos.z }, material: p.material, power: 0.8, hit: false })
    if (dusted || p.crumbles || p.material === 'glass' || (p.material === 'brick' && power > 0.4 && this.fragment(p))) {
      this.ids.delete(b.collider(0).handle)
      this.world.removeRigidBody(b)
      this.bodies[p.id] = null
      p.state = 'rubble'
      return
    }
    b.setBodyType(R.RigidBodyType.Dynamic, true)
    // Let pieces collide with one another, but keep the assisted return path free.
    b.collider(0).setCollisionGroups(0xfffefffe)
    b.setAngularDamping(p.solid ? 1 : 0.38)
    // Large hulls otherwise rock forever and never go to sleep.
    if (p.solid) b.setLinearDamping(0.35)
    const rnd = this.rand
    const foot = p.kind === 'column' && p.level === 0
    const f = this.push
    const along = power * (2 + rnd() * 4), up = power * (rnd() * 2 + 0.5), across = (rnd() - 0.5) * (power * 5 + 1)
    b.setLinvel(
      { x: along * f.x - across * f.z, y: up, z: along * f.z - across * f.x },
      true,
    )
    b.setAngvel(
      {
        x: (rnd() - 0.5) * (foot ? 6 : 2),
        y: (rnd() - 0.5) * 2,
        z: power * 2 * (rnd() - 0.6) + (foot ? 2.4 : 0),
      },
      true,
    )
  }

  private impact(p: Part, ball: Point, speed: number) {
    const near = (v: number, c: number, s: number) => clamp(v, c - s / 2, c + s / 2)
    this.lastHit = {
      x: near(ball.x, p.pos.x, p.size.x),
      y: near(ball.y, p.pos.y, p.size.y),
      z: near(ball.z, p.pos.z, p.size.z),
    }
    const tool = this.excavator.active
    this.push = { x: -1, z: 0 }
    this.hitDelay = tool ? DIGGER.cooldown : 0.13
    this.contacts++
    this.structure.impact(
      p.id,
      this.lastHit,
      tool ? clamp(0.67 + speed * 0.097, 0.73, 1.52) : clamp(speed / 7.6, 0.48, 2.38),
      tool ? g.shock : undefined,
    )
    this.bursts.push({ at: this.lastHit, material: p.material, power: 1, hit: true })
    // Break the nearest panel free immediately so the ball can carry on through.
    const ballBody = this.crane.ball
    if (tool) this.excavator.strikes++
    else {
      const f = this.crane.attackDirection, v = ballBody.linvel(), forward = Math.min(10, speed * 0.62)
      const side = (v.x * f.z - v.z * f.x) * 0.55
      ballBody.setLinvel({ x: f.x * forward + f.z * side, y: v.y * 0.5, z: f.z * forward - f.x * side }, true)
    }
    const parts = this.structure.parts
    const left = parts.filter(attached)
    if (left.length) this.edge = Math.max(...left.map((p) => p.pos.x + p.size.x / 2))
  }

  /**
   * Foremost point of a part that a ball coming from +x can really touch. Slanted
   * parts fill little of their box, so its centre may well be empty.
   */
  private exposed(p: Part, from: number, floor: number): Point | undefined {
    let best: Point | undefined
    for (const v of [0, -0.25, 0.25, -0.45, 0.45])
      for (const w of [0, -0.3, 0.3, -0.45, 0.45]) {
        const y = Math.max(floor, p.pos.y + w * p.size.y), z = p.pos.z + v * p.size.z
        const hit = this.world.castRay(new R.Ray({ x: from, y, z }, { x: -1, y: 0, z: 0 }), from - p.pos.x + p.size.x,
          true, R.QueryFilterFlags.ONLY_FIXED)
        if (!hit || this.ids.get(hit.collider.handle) !== p.id) continue
        const x = from - hit.timeOfImpact
        // Prefer the middle of the part unless another point is clearly nearer.
        if (!best || x > best.x + 1.5) best = { x, y, z }
      }
    return best
  }

  aim() {
    const { radius, travel, machineX, reach } = this.crane.rig
    const face = (p: Part) => p.pos.x + p.size.x / 2
    // Work through the front of the structure, starting with the lane already in use.
    const left = this.structure.parts.filter(attached)
    const front = Math.max(...left.map(face))
    const target = left
      .filter((p) => face(p) > front - 6)
      .sort((a, b) => Math.abs(a.pos.z - this.crane.z) - Math.abs(b.pos.z - this.crane.z) || a.pos.y - b.pos.y)[0]
    if (target) {
      // The end of a ramp is lower than the ball: bring the crane closer and strike its middle.
      const low = target.pos.y + target.size.y / 2 < radius + 0.5
      const spot = this.exposed(target, front + 20, radius + 0.5) ?? { ...target.pos, x: low ? target.pos.x : face(target) }
      const lane = clamp(spot.z, -travel, travel)
      const gap = this.laneEdge(lane, lane) - spot.x, ahead = gap + machineX - reach - radius
      // A sloping stand far behind the front would be cleared by the rising ball: come closer too.
      const advance = low ? face(target) - spot.x : spot.y <= radius + 0.51 ? clamp(gap - 3, 0, 8) : 0
      this.crane.aimAt(Math.max(spot.y, radius + 0.5), spot.z, ahead, true, advance)
    }
  }

  private bucketContact() {
    const dig = this.excavator
    if (this.hitDelay > 0 || dig.toolSpeed < 0.55) return
    // Test actual steel faces against attached panels. A resting or inactive tool never causes damage.
    for (let i = dig.plates.length - 1; i >= 0; i--) {
      const plate = dig.plates[i]
      let target: Part | undefined
      this.world.intersectionsWithShape(
        plate.translation(),
        plate.rotation(),
        plate.shape,
        (other) => {
          const id = this.ids.get(other.handle)
          if (id === undefined || !attached(this.structure.parts[id])) return true
          target = this.structure.parts[id]
          return false
        },
        R.QueryFilterFlags.ONLY_FIXED,
      )
      if (target) {
        this.impact(target, plate.translation(), dig.toolSpeed)
        return
      }
    }
  }

  step(input: Drive = rest, digInput: DigDrive = neutral, pilot?: Pilot) {
    this.hitDelay -= g.step
    const digging = this.excavator.active
    if (digging) this.excavator.step(digInput, this.structure.parts)
    else if (this.arsenal.active) {
      this.arsenal.step(pilot, !!pilot)
      if (this.ticks++ % 12 === 0) {
        this.awake = 0
        this.debris((b) => { if (!b.isSleeping()) this.awake++ })
      }
    }
    else this.crane.step(input, this.laneEdge)
    const ball = this.crane.ball,
      handle = ball.collider(0).handle
    const v = ball.linvel(),
      speed = Math.hypot(v.x, v.y, v.z)
    this.world.step(this.queue)
    const events: [number, number][] = []
    this.queue.drainCollisionEvents((a, b, started) => {
      if (started) events.push([a, b])
    })
    for (const [a, b] of events) {
      if (this.tool === 'crane' && (a === handle || b === handle)) {
        const id = this.ids.get(a === handle ? b : a)
        const direction = this.crane.attackDirection
        if (id === undefined || this.hitDelay > 0 || speed < 3.25 || v.x * direction.x + v.z * direction.z < 0.8) continue
        const part = this.structure.parts[id]
        if (attached(part)) this.impact(part, ball.translation(), speed)
      } else if (this.floor.has(a) || this.floor.has(b)) {
        const id = this.ids.get(this.floor.has(a) ? b : a)
        if (id === undefined) continue
        const p = this.structure.parts[id]
        if (p.state === 'falling') {
          p.state = 'rubble'
          this.bursts.push({
            at: this.bodies[id]!.translation(),
            material: p.material,
            power: 0.34,
            hit: false,
          })
        }
      }
    }
    if (digging) this.bucketContact()
    const before = this.structure.detached
    this.structure.tick(g.step, (p) => this.release(p))
    // Lift the ball out of the pile at completion, without teleporting it.
    if (this.tool === 'crane' && before < this.structure.parts.length && this.structure.progress === 100)
      this.crane.aimAt(this.crane.rig.top - 8.5, this.crane.z, 0, false)
  }
  drain() {
    return this.bursts.splice(0)
  }
  dispose() {
    this.queue.free()
    this.world.free()
    this.bodies.length = 0
    this.chips.length = 0
    this.bursts.length = 0
    this.ids.clear()
  }
}
