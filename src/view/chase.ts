import * as T from 'three'
import { clamp, type Point } from '../config.ts'
import type { Arsenal } from '../physics/arsenal.ts'
import { clearance, type Roof, type Sees } from './orbit.ts'

/** Camera behind a war machine, or in its cockpit. */
export class Chase {
  camera: T.PerspectiveCamera
  inside = false
  sees?: Sees
  /** Underside of whatever covers a point, if it is inside a tunnel. */
  roof?: Roof
  private near = 1
  private up = 0
  private offset = 0
  private lift = 0
  private zoom = 1
  private yaw = 0
  private snap = true
  private look = new T.Vector3()
  private quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(far: number) {
    this.camera = new T.PerspectiveCamera(52, 1, 0.3, far)
  }
  fit(w: number, h: number) {
    this.camera.aspect = w / h
    this.camera.fov = (2 * Math.atan(Math.max(0.49, 0.5 / (w / h))) * 180) / Math.PI
    this.camera.updateProjectionMatrix()
  }
  home() {
    this.offset = this.lift = 0
    this.zoom = 1
    this.snap = true
  }
  shift(move: (p: Point) => Point, turn: number) {
    this.camera.position.copy(move(this.camera.position) as T.Vector3)
    this.yaw += turn
  }
  rotate(x: number, y: number) {
    this.offset -= x * 0.006
    this.lift = clamp(this.lift + y * 0.005, -0.5, 1.15)
  }
  dolly(n: number) {
    this.zoom = clamp(this.zoom * Math.exp(n * 0.001), 0.5, 3)
  }
  /** Lowest roof over the machine or over the way to the camera. */
  private lid(a: Arsenal, fx: number, fz: number, d: number) {
    if (!this.roof || a.y > -1) return
    const found = [0, 0.5, 1].map((t) => this.roof!({ x: a.x - fx * d * t, y: a.y + 1, z: a.z - fz * d * t })).filter((v) => v !== undefined)
    return found.length ? Math.min(...found) : undefined
  }
  update(dt: number, shake: number, a: Arsenal) {
    const c = a.craft
    if (!c) return
    const eye = this.camera, k = this.snap || this.quiet ? 1 : 1 - Math.exp(-dt * 5)
    // Turrets that go all the way round do not drag the camera with them; the hull does.
    this.yaw += Math.atan2(Math.sin(a.heading - this.yaw), Math.cos(a.heading - this.yaw)) * k
    const yaw = (this.inside ? a.heading : this.yaw) + this.offset, fx = -Math.cos(yaw), fz = Math.sin(yaw)
    if (this.inside) {
      const [f, up] = c.camera.eye, hx = -Math.cos(a.heading), hz = Math.sin(a.heading)
      eye.position.set(a.x + hx * f, a.y + up, a.z + hz * f)
      this.look.set(eye.position.x + fx * 20, eye.position.y - (c.mode !== 'hover' ? 0 : 5) - this.lift * 14, eye.position.z + fz * 20)
    } else {
      let d = c.camera.distance * this.zoom
      const base = clamp(c.camera.height + this.lift, 0.03, 1.4)
      const top = a.y + (c.mode !== 'hover' ? c.middle * 1.35 : 0)
      // Sight lines start above the machine, so that a kerb or a bush never counts.
      const from = { x: a.x, y: top + 1.5, z: a.z }, lid = this.lid(a, fx, fz, d)
      const rise = lid === undefined ? clearance(this.sees, from, yaw + Math.PI / 2, base, d) : 0
      this.up += (rise - this.up) * (this.snap ? 1 : 1 - Math.exp(-dt * 4))
      let tilt = Math.min(1.45, base + this.up), fit = 1
      if (lid !== undefined) {
        // Under a roof it cannot go up: it stays low and comes as close as the bends ask for.
        const low = (k: number) => Math.min(tilt, Math.asin(clamp((lid - 0.4 - top) / (d * k), 0.01, 1)))
        while (fit > 0.2 && !this.sees?.({ ...from, y: Math.min(from.y, lid - 0.3) }, this.look.set(a.x - fx * d * fit, top + Math.sin(low(fit)) * d * fit, a.z - fz * d * fit))) fit -= 0.13
        tilt = low(fit)
      }
      this.near += (fit - this.near) * (this.snap ? 1 : 1 - Math.exp(-dt * (fit < this.near ? 9 : 2.5)))
      d *= this.near
      const side = Math.cos(tilt) * d
      eye.position.set(a.x - fx * side, Math.max(Math.min(0, a.y) + 1.2, top + Math.sin(tilt) * d), a.z - fz * side)
      // Looking past the machine keeps it in the lower half, clear of the reticle.
      const past = d * 0.75 * Math.cos(tilt)
      this.look.set(a.x + fx * past, top - d * (c.mode === 'ground' ? 0.06 : c.mode === 'road' ? 0.17 : 0.2), a.z + fz * past)
    }
    if (!this.quiet) {
      eye.position.x += (Math.random() - 0.5) * shake
      eye.position.y += (Math.random() - 0.5) * shake
    }
    eye.lookAt(this.look)
    if (this.inside && !this.quiet) eye.rotateZ(a.bank * 0.5)
    this.snap = false
  }
}
