import R from '@dimforge/rapier3d-compat'
import { GAME, clamp } from '../config.ts'
import { VARA, type Rig } from '../mission/site.ts'

const zero = { x: 0, y: 0, z: 0 }
export type Drive = { turn: number; lift: number; pull: boolean }
export class Crane {
  world: R.World
  hook: R.RigidBody
  ball: R.RigidBody
  cable: R.ImpulseJoint
  readonly rig: Rig
  length: number
  x: number
  z = 0
  angle = 0
  timer = 0
  strikes = 0
  private queued = false
  private assist = false
  private target?: { angle: number; length: number; z: number }
  get aiming() {
    return !!this.target
  }
  /** `ahead` is the gap from the tip to the target; the arc of the swing gains height across it. */
  aimAt(y: number, z: number, ahead = 0) {
    const g = this.rig
    // A crane that can crawl sideways lines up first and only slews for the remainder.
    const lane = clamp(z, -g.travel, g.travel)
    this.target = {
      z: lane,
      angle: clamp(Math.asin(clamp((z - lane) / g.reach, -1, 1)), -GAME.maxYaw, GAME.maxYaw),
      length: clamp(Math.hypot(g.top - y, ahead) + 0.58, g.minCable, g.maxCable),
    }
  }
  get tip() {
    const g = this.rig
    return {
      x: this.x - g.reach * Math.cos(this.angle),
      y: g.top,
      z: this.z + g.reach * Math.sin(this.angle),
    }
  }
  constructor(world: R.World, g: Rig = VARA.rig) {
    this.world = world
    this.rig = g
    this.length = g.startCable
    this.x = g.machineX
    const { x, y, z } = this.tip
    this.hook = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
    this.ball = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y - this.length, z)
        .setLinearDamping(0.185)
        .setAngularDamping(0.6)
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    world.createCollider(
      R.ColliderDesc.ball(g.radius)
        .setMass(1800)
        .setFriction(0.34)
        .setCollisionGroups(0x0001ffff)
        .setRestitution(0.17)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
      this.ball,
    )
    this.cable = this.makeJoint()
  }
  private makeJoint() {
    return this.world.createImpulseJoint(
      R.JointData.rope(this.length, zero, zero),
      this.hook,
      this.ball,
      true,
    )
  }
  enable(on: boolean, edge: number) {
    this.timer = 0
    this.queued = this.assist = false
    this.target = undefined
    this.hook.setEnabled(on)
    this.ball.setEnabled(on)
    if (on) {
      this.x = this.rig.machineX + edge
      const p = this.tip
      this.hook.setTranslation(p, true)
      this.hook.setNextKinematicTranslation(p)
      this.ball.setTranslation({ ...p, y: p.y - this.length }, true)
      this.ball.setLinvel(zero, true)
      this.ball.setAngvel(zero, true)
    }
  }
  swing() {
    if (this.ball.isEnabled() && this.timer <= 0 && !this.aiming) {
      this.timer = this.rig.cooldown
      this.queued = true
      this.assist = true
      return true
    }
    return false
  }
  /** `edge` is the front of the standing structure across the lanes between two z values. */
  step(input: Drive, edge: (from: number, to: number) => number) {
    const g = this.rig
    const dt = GAME.step
    if (input.turn || input.lift || input.pull) this.target = undefined
    const goal = this.timer === 0 ? this.target : undefined
    const turnStep = dt * GAME.rotationSpeed,
      liftStep = dt * g.hoistSpeed
    const turn = goal ? clamp(goal.angle - this.angle, -turnStep, turnStep) : input.turn * turnStep
    const lift = goal ? clamp(this.length - goal.length, -liftStep, liftStep) : input.lift * liftStep
    this.angle = clamp(this.angle + turn, -GAME.maxYaw, GAME.maxYaw)
    const pace = dt * g.crawlSpeed
    let lane = this.z
    if (goal) lane = goal.z
    else if (input.turn && Math.abs(this.angle) >= GAME.maxYaw)
      lane = clamp(this.z + Math.sign(input.turn) * 6, -g.travel, g.travel)
    // Reverse out of the way before crawling in front of a taller standing section.
    const front = g.machineX + edge(this.z, lane)
    this.x += clamp(front - this.x, -pace, pace)
    if (this.x >= front - 6) this.z += clamp(lane - this.z, -pace * 0.6, pace * 0.6)
    if (lift !== 0) {
      const len = clamp(this.length - lift, g.minCable, g.maxCable)
      if (len !== this.length) {
        this.length = len
        this.world.removeImpulseJoint(this.cable, true)
        this.cable = this.makeJoint()
      }
    }
    const tip = this.tip
    this.hook.setNextKinematicTranslation(tip)
    const b = this.ball,
      p = b.translation(),
      v = b.linvel()
    const elapsed = g.cooldown - this.timer
    // A powered winch winds back, releases and returns. During flight Rapier alone
    // resolves the pendulum constraint, gravity and contacts.
    if (this.queued && elapsed >= g.windup) {
      this.queued = false
      this.strikes++
      const vx = -g.launchSpeed
      const vz = clamp((tip.z - p.z) * 2, -4, 4)
      b.applyImpulse(
        {
          x: (vx - v.x) * b.mass(),
          y: (clamp(((p.x - tip.x) * vx) / this.length, -5, 5) - v.y) * b.mass(),
          z: (vz - v.z) * b.mass(),
        },
        true,
      )
    } else if (goal || this.queued || (input.pull && this.timer <= 0) || (this.assist && this.timer < 0.52)) {
      const back = this.queued || input.pull
      const dx = back ? g.back : 0
      const dy = Math.sqrt(this.length ** 2 - dx ** 2)
      const rate = back ? 6 : 4.7
      const swift = g.launchSpeed / GAME.launchSpeed
      b.setLinvel(
        {
          x: clamp((tip.x + dx - p.x) * rate, -10 * swift, 17 * swift),
          y: clamp((tip.y - dy - p.y) * rate, -8 * swift, 12 * swift),
          z: clamp((tip.z - p.z) * rate, -7 * swift, 7 * swift),
        },
        true,
      )
      if (this.timer === 0) this.assist = false
      if (goal && Math.abs(goal.z - this.z) < 0.001 && Math.abs(goal.angle - this.angle) < 0.001 && Math.abs(goal.length - this.length) < 0.001)
        this.target = undefined
    }
    this.timer = Math.max(0, this.timer - dt)
  }
}
