import R from '@dimforge/rapier3d-compat'
import { Excavator, neutral, type DigDrive } from './excavator.ts'
import { DIGGER, GAME as g, clamp, random, type Point } from '../config.ts'
import { Crane, type Drive } from './crane.ts'
import { Structure, attached, type Part } from './structure.ts'
import { materials, type Substance } from './materials.ts'

export type Burst = { at: Point; material: Substance; power: number; hit: boolean }
export type Chip = { body: R.RigidBody; size: Point; material: Substance }
const rest: Drive = { turn: 0, lift: 0, pull: false }
export class Simulation {
  world = new R.World({ x: 0, y: -g.gravity, z: 0 })
  private queue = new R.EventQueue(true)
  private rand = random(814)
  private ids = new Map<number, number>()
  private floor: number
  private hitDelay = 0
  private lastHit: Point = { x: 0, y: 0, z: 0 }
  crane: Crane
  excavator: Excavator
  structure: Structure
  bodies: (R.RigidBody | null)[] = []
  chips: Chip[] = []
  bursts: Burst[] = []
  contacts = 0
  private edge = 0
  get standingEdge() {
    return this.structure.progress === 100 ? -g.bays * g.pitch : this.edge
  }

  constructor(parts?: Part[]) {
    this.structure = new Structure(parts)
    const w = this.world
    w.timestep = g.step
    w.numSolverIterations = 5
    this.floor = w.createCollider(
      R.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(0.84),
    ).handle
    this.crane = new Crane(w)
    this.excavator = new Excavator(w)
    for (const p of this.structure.parts) {
      const { x, y, z } = p.pos,
        s = p.size
      const b = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z))
      const c = w.createCollider(
        R.ColliderDesc.cuboid(s.x * 0.497, s.y * 0.497, s.z * 0.497)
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
    if (this.excavator.active === on) return
    this.crane.enable(!on, this.edge)
    this.excavator.enable(on)
    this.hitDelay = 0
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
    if (p.material === 'glass' || (p.material === 'brick' && power > 0.4 && this.fragment(p))) {
      this.ids.delete(b.collider(0).handle)
      this.world.removeRigidBody(b)
      this.bodies[p.id] = null
      p.state = 'rubble'
      return
    }
    b.setBodyType(R.RigidBodyType.Dynamic, true)
    // Let pieces collide with one another, but keep the assisted return path free.
    b.collider(0).setCollisionGroups(0xfffefffe)
    b.setAngularDamping(0.38)
    const rnd = this.rand
    const foot = p.kind === 'column' && p.level === 0
    b.setLinvel(
      { x: -power * (2 + rnd() * 4), y: power * (rnd() * 2 + 0.5), z: (rnd() - 0.5) * (power * 5 + 1) },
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
    this.hitDelay = tool ? DIGGER.cooldown : 0.13
    this.contacts++
    this.structure.impact(
      p.id,
      this.lastHit,
      tool ? clamp(0.67 + speed * 0.097, 0.73, 1.52) : clamp(speed / 7.6, 0.48, 2.38),
    )
    this.bursts.push({ at: this.lastHit, material: p.material, power: 1, hit: true })
    // Break the nearest panel free immediately so the ball can carry on through.
    const ballBody = this.crane.ball
    if (tool) this.excavator.strikes++
    else
      ballBody.setLinvel(
        { x: -Math.min(10, speed * 0.62), y: ballBody.linvel().y * 0.5, z: ballBody.linvel().z * 0.55 },
        true,
      )
    const parts = this.structure.parts
    for (const col of parts) {
      if (col.kind !== 'column' || !attached(col)) continue
      if (
        !parts.some((other) => other.kind === 'floor' && attached(other) && other.supports.includes(col.id))
      ) {
        col.state = 'loose'
        col.delay = 0.22
      }
    }
    this.structure.propagate()
    const standing = parts.filter((s) => attached(s) && s.kind === 'floor')
    if (standing.length) this.edge = Math.max(...standing.map((s) => s.pos.x + g.pitch / 2))
  }

  aim() {
    const z = this.crane.tip.z
    const panel = this.structure.parts
      .filter((p) => p.kind === 'floor' && attached(p))
      .sort(
        (a, b) => b.pos.x - a.pos.x || a.level - b.level || Math.abs(a.pos.z - z) - Math.abs(b.pos.z - z),
      )[0]
    if (panel) this.crane.aimAt(panel.pos.y, panel.pos.z)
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

  step(input: Drive = rest, digInput: DigDrive = neutral) {
    this.hitDelay -= g.step
    const digging = this.excavator.active
    if (digging) this.excavator.step(digInput, this.structure.parts)
    else this.crane.step(input, this.edge)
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
      if (!digging && (a === handle || b === handle)) {
        const id = this.ids.get(a === handle ? b : a)
        if (id === undefined || this.hitDelay > 0 || speed < 3.25 || v.x > -0.8) continue
        const part = this.structure.parts[id]
        if (attached(part)) this.impact(part, ball.translation(), speed)
      } else if (a === this.floor || b === this.floor) {
        const id = this.ids.get(a === this.floor ? b : a)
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
    if (!digging && before < this.structure.parts.length && this.structure.progress === 100)
      this.crane.aimAt(9.2, 0)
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
