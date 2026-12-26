import * as T from 'three'
import { clamp } from '../config.ts'
import type { Site } from '../mission/site.ts'
export class Orbit {
  camera = new T.PerspectiveCamera(38, 1, 0.15, 375)
  private target = new T.Vector3(1.35, 6.15, -0.75)
  private azimuth = 0.465
  private elevation = 0.158
  private zoom = 1
  private yaw = this.azimuth
  private pitch = this.elevation
  private distance = 1
  private view?: Site['view']
  private goal = new T.Vector3()
  private placed = false
  constructor(view?: Site['view']) {
    if (view) this.camera = new T.PerspectiveCamera(38, 1, 0.6, 1800)
    this.look(view)
  }
  /** Adopt the framing of another objective without easing across the complex. */
  look(view: Site['view']) {
    this.view = view
    this.home()
    this.yaw = this.azimuth
    this.placed = false
  }
  /** On large sites the camera travels with the crane instead of watching a fixed block. */
  follow(crane: { x: number; z: number }) {
    if (!this.view) return
    this.goal.set(crane.x - this.view.ahead, this.view.height, crane.z * 0.6)
  }
  private quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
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
    this.azimuth = this.view?.azimuth ?? 0.465
    this.elevation = 0.158
    this.zoom = 1
  }
  rotate(x: number, y: number) {
    this.azimuth -= x * 0.006
    this.elevation = clamp(this.elevation + y * 0.005, 0.105, 1.44)
  }
  dolly(n: number) {
    this.zoom = clamp(this.zoom * Math.exp(n * 0.001), this.view ? 0.35 : 0.55, this.view ? 3 : 1.83)
  }
  update(dt: number, shake: number) {
    const k = 1 - Math.exp(-dt * 12)
    if (this.view) {
      this.target.lerp(this.goal, this.placed ? 1 - Math.exp(-dt * 2.5) : 1)
      this.placed = true
    }
    this.yaw += (this.azimuth - this.yaw) * k
    // Keep the eye above the outer warehouses as the camera moves away.
    const southWall = T.MathUtils.smoothstep(-Math.cos(this.yaw), 0.25, 0.84)
    const floor = 0.105 + 0.13 * T.MathUtils.smoothstep(this.zoom, 1.02, 1.48) + 0.21 * southWall
    this.pitch += (Math.max(this.elevation, floor) - this.pitch) * k
    this.distance += (this.zoom - this.distance) * k
    const eye = this.camera
    const d = (this.view?.distance ?? 42) * this.distance
    const side = d * Math.cos(this.pitch)
    eye.position
      .set(Math.sin(this.yaw) * side, d * Math.sin(this.pitch), Math.cos(this.yaw) * side)
      .add(this.target)
    eye.lookAt(this.target)
    if (!this.quiet) {
      eye.position.x += (Math.random() - 0.5) * shake
      eye.position.y += (Math.random() - 0.5) * shake
    }
  }
}
