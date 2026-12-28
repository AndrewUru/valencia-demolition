import R from '@dimforge/rapier3d-compat'
import { DIGGER as d, GAME, clamp, type Point } from '../config.ts'
import { attached, type Part } from './structure.ts'
import type { Site } from '../mission/site.ts'

export type DigDrive = {
  throttle: number
  steer: number
  slew: number
  boom: number
  elbow: number
  wrist: number
  boost?: boolean
}
export const neutral: DigDrive = { throttle: 0, steer: 0, slew: 0, boom: 0, elbow: 0, wrist: 0 }
const dt = GAME.step
const approach = (value: number, target: number, rate: number) =>
  value + clamp(target - value, -dt * rate, dt * rate)
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
function rotate(yaw: number, pitch = 0) {
  const c = Math.cos(yaw / 2),
    s = Math.sin(yaw / 2),
    a = Math.cos(pitch / 2),
    b = -Math.sin(pitch / 2)
  return { x: s * b, y: s * a, z: c * b, w: c * a }
}
export function localPoint(
  x: number,
  z: number,
  yaw: number,
  forward: number,
  y: number,
  side: number,
): Point {
  return {
    x: x - forward * Math.cos(yaw) + side * Math.sin(yaw),
    y,
    z: z + forward * Math.sin(yaw) + side * Math.cos(yaw),
  }
}
const length = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
const motion = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t)

// Profile in the vertical plane. Positive wrist opens the scoop away from the cab.
export function linkage(boom: number, elbow: number, wrist: number) {
  const stick = boom - elbow,
    angle = stick + wrist
  const joint = d.pivot + d.boom * Math.cos(boom),
    jointY = d.height + d.boom * Math.sin(boom)
  const pin = joint + d.stick * Math.cos(stick),
    pinY = jointY + d.stick * Math.sin(stick)
  let min = Infinity,
    reach = pin,
    tipY = pinY
  for (const [u, v] of d.profile) {
    reach = pin + u * Math.cos(angle) - v * Math.sin(angle)
    tipY = pinY + u * Math.sin(angle) + v * Math.cos(angle)
    min = Math.min(min, tipY)
  }
  return { joint, jointY, pin, pinY, reach, tipY, stick, angle, min }
}
export class Excavator {
  x: number = d.startX
  z: number = d.startZ
  heading = 0
  slew = 0
  speed = 0
  angular = 0
  leftTrack = 0
  rightTrack = 0
  boom = 0.79
  elbow = 1.98
  wrist = -0.38
  pose = linkage(this.boom, this.elbow, this.wrist)
  chassis: R.RigidBody
  bucket: R.RigidBody
  plates: R.Collider[] = []
  active = false
  aligning = false
  blocked = false
  toolSpeed = 0
  hydraulic = 0
  strokes = 0
  strikes = 0
  timer = 0
  private start = [this.boom, this.elbow, this.wrist]
  get yaw() {
    return this.heading + this.slew
  }
  get pin() {
    return localPoint(this.x, this.z, this.yaw, this.pose.pin, this.pose.pinY, d.offset)
  }
  get tip() {
    return localPoint(this.x, this.z, this.yaw, this.pose.reach, this.pose.tipY, d.offset)
  }

  /** Whether something outside this site is in the way of a circle on the ground. */
  obstructed?: (x: number, z: number, radius: number) => boolean
  constructor(world: R.World, start?: Site['digger']) {
    if (start) { this.x = start.x; this.z = start.z }
    const mount = () => world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
    this.chassis = mount()
    this.bucket = mount()
    for (const z of [-1.03, 1.03])
      world.createCollider(
        R.ColliderDesc.cuboid(2.07, 0.46, 0.39)
          .setTranslation(0, 0.52, z)
          .setCollisionGroups(0x0002fffe)
          .setFriction(0.82),
        this.chassis,
      )
    for (let i = 1; i < d.profile.length; i++) {
      const [x, y] = d.profile[i - 1],
        [u, v] = d.profile[i]
      const plate = R.ColliderDesc.cuboid(Math.hypot(u - x, v - y) / 2 + 0.012, 0.075, d.width / 2)
        .setTranslation(-(x + u) / 2, (y + v) / 2, 0)
        .setRotation(rotate(0, Math.atan2(v - y, u - x)))
        .setCollisionGroups(0x0002fffe)
        .setFriction(0.92)
        .setActiveCollisionTypes(R.ActiveCollisionTypes.DEFAULT | R.ActiveCollisionTypes.KINEMATIC_FIXED)
      this.plates.push(world.createCollider(plate, this.bucket))
    }
    this.chassis.setTranslation({ x: this.x, y: 0, z: this.z }, false)
    this.bucket.setTranslation(this.pin, false)
    this.bucket.setRotation(rotate(this.yaw, this.pose.angle), false)
    this.enable(false)
  }
  enable(on: boolean) {
    this.active = on
    this.aligning = false
    this.speed = this.angular = this.timer = this.hydraulic = this.toolSpeed = 0
    this.blocked = false
    this.chassis.setEnabled(on)
    this.bucket.setEnabled(on)
  }
  /** Put the machine somewhere else, keeping the pose of its arm. */
  place(x: number, z: number, heading: number, slew = 0) {
    this.x = x; this.z = z; this.heading = wrap(heading); this.slew = slew
    this.speed = this.angular = 0
    this.blocked = false
    this.chassis.setTranslation({ x, y: 0, z }, true)
    this.chassis.setRotation(rotate(this.heading), true)
    this.bucket.setTranslation(this.pin, true)
    this.bucket.setRotation(rotate(this.yaw, this.pose.angle), true)
  }
  align() {
    if (!this.active) return
    this.timer = 0
    this.aligning = true
  }
  scoop() {
    if (!this.active || this.timer > 0) return false
    this.start = [this.boom, this.elbow, this.wrist]
    this.aligning = false
    this.timer = d.stroke
    this.strokes++
    return true
  }
  // Reject a chassis move into an intact ground-level bay. Detached pieces are pushed by Rapier.
  private canDrive(x: number, z: number, heading: number, parts: Part[]) {
    if (this.obstructed?.(x, z, 2)) return false
    for (const p of parts) {
      if (p.level !== 0 || !attached(p) || p.pos.y - p.size.y / 2 > 1.82) continue
      for (const u of [-1, 0, 1]) {
        const mid = localPoint(x, z, heading, u, 0, 0)
        const dx = Math.max(0, Math.abs(mid.x - p.pos.x) - p.size.x / 2)
        const dz = Math.max(0, Math.abs(mid.z - p.pos.z) - p.size.z / 2)
        if (dx * dx + dz * dz < 1.53 ** 2) return false
      }
    }
    return true
  }
  private tracks(input: DigDrive, parts: Part[]) {
    const gear = input.boost ? 4.5 : 1, goal = input.throttle * (input.throttle < 0 ? d.maxReverse : d.maxForward * gear)
    this.speed = approach(this.speed, goal, goal * this.speed < 0 || !goal ? d.brake * 1.5 : d.accel * gear)
    this.angular = approach(this.angular, input.steer * d.steering, 3.8)
    const a = wrap(this.heading + dt * this.angular)
    if (this.angular && this.canDrive(this.x, this.z, a, parts)) this.heading = a
    else this.angular = 0
    const x = this.x - dt * this.speed * Math.cos(this.heading),
      z = this.z + dt * this.speed * Math.sin(this.heading)
    this.blocked = !!this.speed && !this.canDrive(x, z, this.heading, parts)
    if (this.blocked) this.speed = 0
    else {
      this.x = x
      this.z = z
    }
    this.leftTrack += dt * (this.speed - this.angular * 1.03)
    this.rightTrack += dt * (this.speed + this.angular * 1.03)
    this.chassis.setNextKinematicTranslation({ x: this.x, y: 0, z: this.z })
    this.chassis.setNextKinematicRotation(rotate(this.heading))
  }
  private arm(input: DigDrive) {
    this.slew = wrap(this.slew + input.slew * d.slew * dt)
    if (input.boom || input.elbow || input.wrist) this.timer = 0
    if (input.boom || input.elbow || input.wrist || input.slew) this.aligning = false
    if (this.aligning) {
      this.slew = approach(this.slew, 0, d.slew)
      this.boom = approach(this.boom, 0.79, d.lift)
      this.elbow = approach(this.elbow, 1.98, d.fold)
      this.wrist = approach(this.wrist, -0.38, d.curl)
      if (!this.slew && this.boom === 0.79 && this.elbow === 1.98 && this.wrist === -0.38)
        this.aligning = false
    } else if (this.timer > 0) {
      this.timer = Math.max(0, this.timer - dt)
      const t = 1 - this.timer / d.stroke
      const extended = [0.59, 1.47, -0.25],
        down = [0.39, 1.58, -0.54],
        curled = [0.76, 2.03, -1.05]
      const [from, to, phase] =
        t < 0.34
          ? ([this.start, extended, t / 0.34] as const)
          : t < 0.53
            ? ([extended, down, (t - 0.34) / 0.19] as const)
            : t < 0.81
              ? ([down, curled, (t - 0.53) / 0.28] as const)
              : ([curled, this.start, (t - 0.81) / 0.19] as const)
      this.boom = motion(from[0], to[0], phase)
      this.elbow = motion(from[1], to[1], phase)
      this.wrist = motion(from[2], to[2], phase)
    } else {
      this.boom = clamp(this.boom + input.boom * d.lift * dt, ...d.boomRange)
      this.elbow = clamp(this.elbow + input.elbow * d.fold * dt, ...d.elbowRange)
      this.wrist = clamp(this.wrist + input.wrist * d.curl * dt, ...d.wristRange)
    }
    // Raise only as much as required to prevent any lip of the bucket entering the ground.
    this.pose = linkage(this.boom, this.elbow, this.wrist)
    if (this.pose.min < 0.1) {
      let lo = this.boom,
        hi = d.boomRange[1] as number
      for (let i = 0; i < 13; i++) {
        const mid = (lo + hi) * 0.5
        if (linkage(mid, this.elbow, this.wrist).min < 0.1) lo = mid
        else hi = mid
      }
      this.boom = hi
      this.pose = linkage(this.boom, this.elbow, this.wrist)
    }
  }
  step(input: DigDrive, parts: Part[]) {
    const p = this.pin,
      q = this.tip
    this.tracks(input, parts)
    this.arm(input)
    this.toolSpeed = Math.max(length(p, this.pin), length(q, this.tip)) / dt
    this.hydraulic =
      this.aligning || this.timer > 0 || input.boom || input.elbow || input.wrist || input.slew ? 1 : 0
    this.bucket.setNextKinematicTranslation(this.pin)
    this.bucket.setNextKinematicRotation(rotate(this.yaw, this.pose.angle))
  }
}
