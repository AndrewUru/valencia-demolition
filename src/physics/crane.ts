import R from '@dimforge/rapier3d-compat'
import { GAME, clamp } from '../config.ts'
import type { Rig } from '../mission/site.ts'

const zero = { x: 0, y: 0, z: 0 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const rotation = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
const approach = (a: number, b: number, step: number) => a + clamp(b - a, -step, step)
export const CRANE_DRIVE = { forward: 3.1, reverse: 2.3, accel: 1.8, brake: 4, steering: 0.6 } as const
export type Drive = { turn: number; lift: number; pull: boolean; throttle?: number; steer?: number; boost?: boolean }
type Target = { angle: number; length: number; z: number; position: boolean; advance: number }

export class Crane {
  world: R.World
  hook: R.RigidBody
  ball: R.RigidBody
  chassis: R.RigidBody
  cable: R.ImpulseJoint
  readonly rig: Rig
  /** Whether something outside this site is in the way of a circle on the ground. */
  obstructed?: (x: number, z: number, radius: number) => boolean
  private clearance: R.Cuboid
  length: number
  x: number
  z = 0
  heading = 0
  /** Upper carriage angle relative to the tracks. */
  angle = 0
  speed = 0
  angular = 0
  blocked = false
  leftTrack = 0
  rightTrack = 0
  timer = 0
  strikes = 0
  private queued = false
  private assist = false
  private strikeYaw = 0
  private target?: Target
  get aiming() { return !!this.target }
  get yaw() { return this.heading + this.angle }
  get attackDirection() {
    const yaw = this.timer > 0 && !this.queued ? this.strikeYaw : this.yaw
    return { x: -Math.cos(yaw), z: Math.sin(yaw) }
  }

  /** G returns to a working lane without teleporting; manual controls cancel it. */
  aimAt(y: number, z: number, ahead = 0, position = true, advance = 0) {
    const g = this.rig
    const lane = position ? clamp(z, -g.travel, g.travel) : this.z
    const lateral = position ? z - lane : 0
    const distance = g.reach + g.radius + ahead - advance
    const gap = Math.hypot(distance, lateral) - g.reach - g.radius
    this.target = {
      z: lane, position, advance,
      angle: position ? Math.atan2(lateral, distance) : this.angle,
      length: clamp(Math.hypot(g.top - y, gap) + 0.58, g.minCable, g.maxCable),
    }
    this.speed = this.angular = 0
    this.blocked = false
  }
  get tip() {
    return {
      x: this.x - this.rig.reach * Math.cos(this.yaw),
      y: this.rig.top,
      z: this.z + this.rig.reach * Math.sin(this.yaw),
    }
  }
  constructor(world: R.World, g: Rig) {
    this.world = world
    this.rig = g
    this.length = g.startCable
    this.x = g.startX ?? g.machineX
    const k = g.chassis
    this.clearance = new R.Cuboid(3.55 * k, 1.4 * k, 2.26 * k)
    this.chassis = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(this.x, 0, 0))
    for (const z of [-1.72, 1.72]) world.createCollider(
      R.ColliderDesc.cuboid(3.45 * k, 0.55 * k, 0.55 * k)
        .setTranslation(0, 0.74 * k, z * k).setFriction(0.82).setCollisionGroups(0x0002fffe), this.chassis)
    const { x, y, z } = this.tip
    this.hook = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
    this.ball = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(x, y - this.length, z)
        .setLinearDamping(0.185).setAngularDamping(0.6).setCcdEnabled(true).setCanSleep(false),
    )
    world.createCollider(R.ColliderDesc.ball(g.radius).setMass(1800).setFriction(0.34)
      .setCollisionGroups(0x0001ffff).setRestitution(0.17).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), this.ball)
    this.cable = this.makeJoint()
  }
  private makeJoint() {
    return this.world.createImpulseJoint(R.JointData.rope(this.length, zero, zero), this.hook, this.ball, true)
  }
  /** Put the crane somewhere else with its ball at rest under the tip. */
  place(x: number, z: number, heading: number, angle = 0, length = this.length) {
    this.halt()
    this.x = x; this.z = z; this.heading = wrap(heading); this.angle = angle
    this.blocked = false
    this.length = clamp(length, this.rig.minCable, this.rig.maxCable)
    const tip = this.tip
    this.chassis.setTranslation({ x, y: 0, z }, true)
    this.chassis.setRotation(rotation(this.heading), true)
    this.hook.setTranslation(tip, true)
    this.world.removeImpulseJoint(this.cable, true)
    this.ball.setTranslation({ x: tip.x, y: tip.y - this.length, z: tip.z }, true)
    this.ball.setLinvel(zero, true)
    this.ball.setAngvel(zero, true)
    this.cable = this.makeJoint()
  }
  halt() {
    this.speed = this.angular = 0
    this.target = undefined
    if (this.queued) { this.queued = this.assist = false; this.timer = 0 }
  }
  enable(on: boolean) {
    this.timer = this.speed = this.angular = 0
    this.queued = this.assist = this.blocked = false
    this.target = undefined
    this.chassis.setEnabled(on)
    this.hook.setEnabled(on)
    this.ball.setEnabled(on)
    // Both chassis and ball keep their positions while the other tool is selected.
    if (on) {
      this.hook.setTranslation(this.tip, true)
      this.hook.setNextKinematicTranslation(this.tip)
      this.ball.setLinvel(zero, true)
      this.ball.setAngvel(zero, true)
    }
  }
  swing() {
    if (this.ball.isEnabled() && this.timer <= 0 && !this.aiming) {
      this.timer = this.rig.cooldown
      this.queued = this.assist = true
      return true
    }
    return false
  }
  /** Test the rotated chassis, not just its centre. Dynamic rubble is pushed by the tracks. */
  private canDrive(x: number, z: number, yaw: number) {
    const k = this.rig.chassis, c = Math.cos(yaw), s = Math.sin(yaw)
    for (const u of [-1.6, 0, 1.6]) if (this.obstructed?.(x - u * k * c, z + u * k * s, 2.1 * k)) return false
    let clear = true
    this.world.intersectionsWithShape({ x, y: 1.5 * k, z }, rotation(yaw), this.clearance, () => {
      clear = false
      return false
    }, R.QueryFilterFlags.ONLY_FIXED)
    return clear
  }
  private move(x: number, z: number, heading: number) {
    if (!this.canDrive(x, z, heading)) { this.blocked = true; return false }
    const distance = -(x - this.x) * Math.cos(heading) + (z - this.z) * Math.sin(heading)
    const turn = wrap(heading - this.heading) * 1.72 * this.rig.chassis
    this.leftTrack += distance - turn
    this.rightTrack += distance + turn
    this.x = x; this.z = z; this.heading = heading
    return true
  }
  private drive(input: Drive) {
    const d = CRANE_DRIVE, dt = GAME.step, throttle = input.throttle ?? 0, steer = input.steer ?? 0
    const gear = input.boost ? 4.5 : 1, speed = throttle * (throttle < 0 ? d.reverse : d.forward * gear)
    this.speed = approach(this.speed, speed, dt * (!speed || speed * this.speed < 0 ? d.brake * (Math.abs(this.speed) > d.forward ? 2 : 1) : d.accel * (gear > 1 ? 3 : 1)))
    this.angular = approach(this.angular, steer * d.steering, dt * 2.4)
    if (this.angular && !this.move(this.x, this.z, wrap(this.heading + this.angular * dt))) this.angular = 0
    if (this.speed && !this.move(this.x - this.speed * dt * Math.cos(this.heading),
      this.z + this.speed * dt * Math.sin(this.heading), this.heading)) this.speed = 0
  }
  /** Guidance uses a clear front strip; a blocked route stops rather than crossing a building. */
  private guide(goal: Target, edge: (from: number, to: number) => number) {
    if (!goal.position) return true
    const pace = GAME.step * this.rig.crawlSpeed
    if (Math.abs(this.heading) > 0.001) {
      this.move(this.x, this.z, approach(this.heading, 0, GAME.step * CRANE_DRIVE.steering))
      return false
    }
    const front = this.rig.machineX + edge(this.z, goal.z) - goal.advance
    const x = approach(this.x, front, pace)
    // Back clear of protruding bays before changing lane.
    const z = this.x >= front - 6 ? approach(this.z, goal.z, pace * 0.6) : this.z
    this.move(x, z, this.heading)
    return Math.abs(front - this.x) < 0.001 && Math.abs(goal.z - this.z) < 0.001
  }
  step(input: Drive, edge: (from: number, to: number) => number) {
    const g = this.rig, dt = GAME.step
    this.blocked = false
    const driving = !!(input.throttle || input.steer)
    if (driving || input.turn || input.lift || input.pull) this.target = undefined
    if (driving && this.queued) { this.queued = this.assist = false; this.timer = 0 }
    let goal = this.timer === 0 ? this.target : undefined
    const placed = goal ? this.guide(goal, edge) : false
    if (goal && this.blocked) { this.target = goal = undefined }
    if (!goal) this.drive(input)
    const turn = goal ? clamp(wrap(goal.angle - this.angle), -dt * GAME.rotationSpeed, dt * GAME.rotationSpeed) : input.turn * dt * GAME.rotationSpeed
    const lift = goal ? clamp(this.length - goal.length, -dt * g.hoistSpeed, dt * g.hoistSpeed) : input.lift * dt * g.hoistSpeed
    this.angle = wrap(this.angle + turn)
    if (lift !== 0) {
      const length = clamp(this.length - lift, g.minCable, g.maxCable)
      if (length !== this.length) {
        this.length = length
        this.world.removeImpulseJoint(this.cable, true)
        this.cable = this.makeJoint()
      }
    }
    this.chassis.setNextKinematicTranslation({ x: this.x, y: 0, z: this.z })
    this.chassis.setNextKinematicRotation(rotation(this.heading))
    const tip = this.tip
    this.hook.setNextKinematicTranslation(tip)
    const b = this.ball, p = b.translation(), v = b.linvel()
    const forward = { x: -Math.cos(this.yaw), z: Math.sin(this.yaw) }
    const side = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }
    if (this.queued && g.cooldown - this.timer >= g.windup) {
      this.queued = false
      this.strikes++
      this.strikeYaw = this.yaw
      const lateral = clamp(((tip.x - p.x) * side.x + (tip.z - p.z) * side.z) * 2, -4, 4)
      const along = (p.x - tip.x) * forward.x + (p.z - tip.z) * forward.z
      b.applyImpulse({
        x: (forward.x * g.launchSpeed + side.x * lateral - v.x) * b.mass(),
        y: (clamp(along * g.launchSpeed / this.length, -5, 5) - v.y) * b.mass(),
        z: (forward.z * g.launchSpeed + side.z * lateral - v.z) * b.mass(),
      }, true)
    } else if (goal || this.queued || input.boost || input.steer || Math.abs(this.speed) > CRANE_DRIVE.forward + 0.1 || (input.pull && this.timer <= 0) || (this.assist && this.timer < 0.52)) {
      const back = this.queued || input.pull, offset = back ? g.back : 0
      const dy = Math.sqrt(Math.max(0, this.length ** 2 - offset ** 2))
      const rate = back ? 6 : 4.7, swift = g.launchSpeed / GAME.launchSpeed
      // Resolve the winch in the boom's plane, so it works from every heading.
      const dx = tip.x - forward.x * offset - p.x, dz = tip.z - forward.z * offset - p.z
      const along = clamp((dx * forward.x + dz * forward.z) * rate, -17 * swift, 10 * swift)
      const across = clamp((dx * side.x + dz * side.z) * rate, -7 * swift, 7 * swift)
      b.setLinvel({ x: forward.x * along + side.x * across,
        y: clamp((tip.y - dy - p.y) * rate, -8 * swift, 12 * swift), z: forward.z * along + side.z * across }, true)
      if (this.timer === 0) this.assist = false
      if (goal && placed && Math.abs(wrap(goal.angle - this.angle)) < 0.001 && Math.abs(goal.length - this.length) < 0.001)
        this.target = undefined
    }
    this.timer = Math.max(0, this.timer - dt)
  }
}

