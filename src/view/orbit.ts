import * as T from 'three'
import { clamp, type Point } from '../config.ts'
import type { Site } from '../mission/site.ts'

/** Whether nothing stands between two points. */
export type Sees = (from: Point, to: Point) => boolean
/** Level of the roof over a point, if there is one. */
export type Roof = (at: Point) => number | undefined
/** Framing on the road, away from any landmark. */
const ROAD = { distance: 62, height: 11, ahead: 9 }

export class Orbit {
  camera = new T.PerspectiveCamera(38, 1, 0.6, 1800)
  sees?: Sees
  private target = new T.Vector3()
  private azimuth = 0.465
  private elevation = 0.158
  private zoom = 1
  private yaw = this.azimuth
  private pitch = this.elevation
  private distance = 1
  private lift = 0
  private view: Site['view']
  /** Framing in use, on its way to the one wanted. */
  private now: { distance: number; height: number; ahead: number }
  private goal = new T.Vector3()
  private placed = false
  private road = false
  private crane = { x: 0, z: 0, yaw: 0, heading: 0, speed: 0 }
  private quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(view: Site['view']) {
    this.view = view
    this.now = { ...view }
    this.look(view)
  }
  /** Adopt the framing of another place without easing. */
  look(view: Site['view']) {
    this.view = view
    this.home()
    this.yaw = this.azimuth
    this.placed = false
  }
  /** Carry on in the frame of another landmark, moved and turned like everything else. */
  shift(move: (p: Point) => Point, turn: number, view: Site['view']) {
    this.target.copy(move(this.target) as T.Vector3)
    this.yaw += turn
    this.azimuth += turn
    this.view = view
  }
  /** Follow the crane and its boom, or, on the road, stay behind it. */
  follow(crane: { x: number; z: number; yaw?: number; heading?: number; speed?: number }, road = false) {
    this.road = road
    this.crane = { yaw: 0, heading: 0, speed: 0, ...crane }
  }
  fit(w: number, h: number) {
    const a = w / h
    this.camera.aspect = a
    // Keep room for the tip on wide screens. On a tall viewport, use more
    // of the width for the building instead of padding it with extra ground.
    const sideMargin = T.MathUtils.lerp(0.392, 0.517, T.MathUtils.smoothstep(a, 0.86, 1.51))
    this.camera.fov = (2 * Math.atan(Math.max(0.35, sideMargin / a)) * 180) / Math.PI
    this.camera.updateProjectionMatrix()
  }
  home() {
    this.azimuth = this.view.azimuth ?? 0.465
    this.elevation = 0.158
    this.zoom = 1
    // On the road there is only one way back: behind the machine.
    if (this.road && this.placed) this.azimuth = this.crane.heading + Math.PI / 2
  }
  rotate(x: number, y: number) {
    this.azimuth -= x * 0.006
    this.elevation = clamp(this.elevation + y * 0.005, 0.105, 1.44)
  }
  dolly(n: number) {
    this.zoom = clamp(this.zoom * Math.exp(n * 0.001), 0.35, 3)
  }
  update(dt: number, shake: number) {
    const k = 1 - Math.exp(-dt * 12), slow = this.placed ? 1 - Math.exp(-dt * 1.6) : 1
    const want = this.road ? ROAD : this.view, c = this.crane, now = this.now
    now.distance += (want.distance - now.distance) * slow
    now.height += (want.height - now.height) * slow
    now.ahead += (want.ahead - now.ahead) * slow
    const yaw = this.road ? c.heading : c.yaw
    this.goal.set(c.x - now.ahead * Math.cos(yaw), now.height, c.z + now.ahead * Math.sin(yaw))
    this.target.lerp(this.goal, this.placed ? 1 - Math.exp(-dt * (this.road ? 6 : 2.5)) : 1)
    if (this.road && c.speed) {
      const behind = c.heading + Math.PI / 2 - this.azimuth
      this.azimuth += Math.atan2(Math.sin(behind), Math.cos(behind)) * (1 - Math.exp(-dt * 1.3))
    }
    this.yaw += (this.azimuth - this.yaw) * k
    this.distance += (this.zoom - this.distance) * k
    const floor = this.road ? 0.4 : 0.105 + 0.13 * T.MathUtils.smoothstep(this.zoom, 1.02, 1.48)
    const pitch = Math.max(this.elevation, floor), d = now.distance * this.distance
    this.lift += (clearance(this.sees, this.target, this.yaw, pitch, d) - this.lift) * (this.placed ? 1 - Math.exp(-dt * 4) : 1)
    this.pitch += (pitch + this.lift - this.pitch) * (this.placed ? k : 1)
    this.placed = true
    const eye = this.camera
    place(eye.position, this.target, this.yaw, this.pitch, d)
    eye.lookAt(this.target)
    if (!this.quiet) {
      eye.position.x += (Math.random() - 0.5) * shake
      eye.position.y += (Math.random() - 0.5) * shake
    }
  }
}
export function place(out: T.Vector3, target: Point, yaw: number, pitch: number, d: number) {
  const side = d * Math.cos(pitch)
  return out.set(target.x + Math.sin(yaw) * side, target.y + d * Math.sin(pitch), target.z + Math.cos(yaw) * side)
}
const probe = new T.Vector3()
/** How much higher the camera has to be to see the machine over the roofs. */
export function clearance(sees: Sees | undefined, target: Point, yaw: number, pitch: number, d: number) {
  if (!sees) return 0
  for (let up = 0; pitch + up < 1.4; up += 0.12) if (sees(target, place(probe, target, yaw, pitch + up, d))) return up
  return Math.max(0, 1.4 - pitch)
}
