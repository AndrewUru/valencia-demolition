import * as T from 'three'
import { clamp } from '../config.ts'
import { localPoint, type Excavator } from '../physics/excavator.ts'
import { Orbit } from './orbit.ts'
import { Chase } from './chase.ts'
import type { Arsenal } from '../physics/arsenal.ts'
import type { Site } from '../mission/site.ts'

export class Operator {
  private crane: Orbit
  private site?: Site['view']
  private chase: Chase
  /** War machine at the controls, if any. */
  private pilot?: Arsenal
  constructor(site?: Site['view']) {
    this.site = site
    this.crane = new Orbit(site)
    this.chase = new Chase(site ? 1800 : 500)
    if (site)
      for (const camera of [this.exterior, this.cabin]) {
        camera.near = 0.12
        camera.far = 1800
      }
  }
  private exterior = new T.PerspectiveCamera(49, 1, 0.1, 375)
  private cabin = new T.PerspectiveCamera(71, 1, 0.045, 375)
  private pivot = new T.Vector3()
  private offset = 1.03
  private height = 0.365
  private zoom = 1
  private glance = 0
  private tilt = -0.314
  private snap = true
  private quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
  digging = false
  inside = false
  get camera() {
    if (this.pilot) return this.chase.camera
    return !this.digging ? this.crane.camera : this.inside ? this.cabin : this.exterior
  }
  fit(w: number, h: number) {
    this.crane.fit(w, h)
    this.chase.fit(w, h)
    const a = w / h
    this.cabin.aspect = this.exterior.aspect = a
    this.exterior.fov = (2 * Math.atan(Math.max(0.441, 0.395 / a)) * 180) / Math.PI
    this.cabin.fov = (2 * Math.atan(Math.max(0.655, 0.56 / a)) * 180) / Math.PI
    this.cabin.updateProjectionMatrix()
    this.exterior.updateProjectionMatrix()
    this.snap = true
  }
  /** Move to another objective of the same mission. */
  look(site: Site['view']) {
    this.site = site
    this.crane.look(site)
    this.home()
  }
  select(on: boolean, pilot?: Arsenal) {
    this.pilot = pilot
    this.chase.inside = false
    this.chase.home()
    this.digging = on
    this.inside = false
    this.snap = true
  }
  changeCamera() {
    if (this.pilot) {
      this.inside = this.chase.inside = !this.inside
      this.chase.home()
      return
    }
    if (!this.digging) {
      this.home()
      return
    }
    this.inside = !this.inside
    this.snap = true
    this.glance = 0
    this.tilt = -0.314
  }
  home() {
    this.offset = 1.03
    this.height = 0.365
    this.zoom = 1
    this.glance = 0
    this.tilt = -0.314
    this.crane.home()
    this.chase.home()
    this.snap = true
  }
  rotate(x: number, y: number) {
    if (this.pilot) return this.chase.rotate(x, y)
    if (!this.digging) return this.crane.rotate(x, y)
    if (this.inside) {
      this.glance = clamp(this.glance - x * 0.004, -1, 1)
      this.tilt = clamp(this.tilt - y * 0.004, -0.82, 0.54)
    } else {
      this.offset += x * 0.006
      this.height = clamp(this.height + y * 0.005, 0.15, 1.39)
    }
  }
  dolly(delta: number) {
    if (this.pilot) return this.chase.dolly(delta)
    if (!this.digging) this.crane.dolly(delta)
    else if (!this.inside) this.zoom = clamp(this.zoom * Math.exp(delta * 0.001), 0.64, 1.64)
  }
  update(dt: number, shake: number, e: Excavator, edge = 0, crane?: { x: number; z: number; yaw?: number }) {
    if (this.pilot) return this.chase.update(dt, shake, this.pilot)
    if (crane) this.crane.follow(crane)
    if (!this.digging) return this.crane.update(dt, shake)
    const eye = this.camera
    if (this.inside) {
      eye.position.copy(localPoint(e.x, e.z, e.yaw, 0.98, 2.88, 0.86))
      const yaw = e.yaw - 0.135 + this.glance
      eye.lookAt(
        eye.position.x - Math.cos(yaw),
        eye.position.y + Math.tan(this.tilt),
        eye.position.z + Math.sin(yaw),
      )
    } else {
      const k = this.snap || this.quiet ? 1 : 1 - Math.exp(-dt * 10)
      const focus = localPoint(e.x, e.z, e.yaw, 2.41, 1.97 + (e.pose.jointY - 4.9) * 0.26, 0)
      const az = this.offset - e.yaw
      const d = 14.3 * this.zoom,
        side = d * Math.cos(this.height)
      const x = focus.x + side * Math.cos(az),
        z = focus.z + side * Math.sin(az)
      let y = focus.y + d * Math.sin(this.height)
      // Lift over warehouses and the standing part of the central block.
      if (this.site) {
        const { roof, under, halfWidth } = this.site
        if (x < edge + 1 && Math.abs(z) < halfWidth) {
          // Above a building, or low enough to see beneath a bridge deck.
          if (roof) y = Math.max(y, roof)
          else if (under) y = Math.min(y, under)
        }
      } else if (z < -16 || x < -23) y = Math.max(y, 10.8)
      if (!this.site && edge > -12.8) {
        for (let i = 2; i <= 10; i++) {
          const px = focus.x + ((x - focus.x) * i) / 10,
            pz = focus.z + ((z - focus.z) * i) / 10
          if (px > -13.1 && px < edge + 0.3 && Math.abs(pz) < 5.2) {
            y = Math.max(y, 17.8)
            break
          }
        }
      }
      eye.position.lerp(new T.Vector3(x, y, z), k)
      this.pivot.lerp(new T.Vector3().copy(focus), k)
      eye.lookAt(this.pivot)
    }
    if (!this.quiet) eye.position.y += shake * (this.inside ? 0.12 : 0.35) * (Math.random() - 0.5)
    this.snap = false
  }
}
