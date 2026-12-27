import * as T from 'three'
import { VARA, type Rig } from '../mission/site.ts'
import type { Crane } from '../physics/crane.ts'
import { Batch, cube, glass, lineBetween, paint, sphere, tube, type V3 } from './batch.ts'
import { hazard, label, shadow } from './surfaces.ts'

const sun = 0xffb400,
  dark = 0x22282e,
  black = 0x171b1e,
  steel = 0x454a4a,
  shine = 0xffcc34
const badge = label('VD · 07', '#ffba10', '#20262b')

function tracks() {
  const b = new Batch()
  b.box(dark, 0, 0.94, 0, 5.5, 0.85, 3.1)
  for (const s of [-1, 1]) {
    const z = s * 1.72
    b.box(black, 0, 0.74, z, 5.92, 1.1, 1.05)
    b.box(steel, 0, 0.68, z, 5.63, 0.65, 1.08)
    for (let i = -3; i <= 3; i++) {
      const r = Math.abs(i) === 3 ? 0.67 : 0.4
      for (const [k, col] of [black, steel, dark, sun].entries()) {
        b.beam(
          col,
          [i * 0.96, 0.71, z - s * 0.43],
          [i * 0.96, 0.71, z + s * (0.54 + k * 0.02)],
          r * [1, 0.82, 0.59, 0.28][k],
          paint,
          true,
        )
      }
    }
    for (let i = -11; i <= 11; i++)
      for (const y of [0.1, 1.35]) {
        b.box(0x3e4140, i * 0.254, y, z, 0.23, 0.17, 1.13)
        b.box(0x242728, i * 0.254, y + 0.11, z, 0.091, 0.058, 1.11)
      }
    for (const k of [-1, 1])
      for (let i = -4; i <= 4; i++) {
        const a = (i / 4) * Math.PI * 0.49
        const v = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), k * a)
        b.shape(
          cube,
          steel,
          [k * (2.88 + Math.cos(a) * 0.64), 0.727 + Math.sin(a) * 0.64, z],
          [0.16, 0.21, 1.13],
          paint,
          v,
        )
      }
  }
  b.shape(tube, black, [0, 1.55, 0], [1.84, 0.35, 1.84])
  return b.build()
}

function craneBody(span: number, top: number, panels: number) {
  const b = new Batch()
  b.box(sun, 0, 1.94, 0, 6.35, 0.58, 4.07, paint)
  b.box(black, 0.11, 1.76, 0, 6.4, 0.18, 4.12)
  b.box(sun, 1.35, 2.94, 0, 3.65, 1.59, 3.8, paint)
  b.box(dark, 3.16, 2.62, 0, 0.36, 1.89, 3.93)
  b.box(0xffffff, 3.355, 2.81, 0, 0.034, 0.54, 3.89, hazard)
  b.box(sun, 3.14, 3.66, 0, 0.47, 0.29, 4, paint)
  for (const s of [-1, 1]) {
    b.box(0xffffff, 1.7, 3, s * 1.922, 2.05, 0.68, 0.052, badge)
    for (let i = 0; i < 7; i++) b.box(dark, 0.02, 2.54 + i * 0.12, s * 1.928, 0.74, 0.065, 0.04)
    b.box(0xffffff, 2.62, 1.98, s * 2.045, 0.95, 0.27, 0.03, hazard)
    for (const x of [0.05, 1.4, 2.95]) b.box(dark, x, 4.1, s * 1.8, 0.04, 0.82, 0.04)
    for (const y of [4.1, 4.5]) b.box(dark, 1.5, y, s * 1.8, 2.96, 0.053, 0.05)
    b.beam(dark, [2.6, 3.7, s * 1.19], [0.6, 6, s * 0.86], 0.215)
    b.beam(steel, [-0.58, 3.42, s * 0.92], [0.6, 6, s * 0.86], 0.198)
    b.beam(dark, [0.58, 5.97, s * 0.86], [-span + 0.1, top, s * 0.43], 0.043, paint, true)
    b.beam(black, [2.83, 3.73, s * 1.09], [0.65, 5.85, s * 0.86], 0.045, paint, true)
  }
  b.box(steel, 0.6, 5.93, 0, 0.39, 0.39, 2)
  b.shape(tube, dark, [2.43, 4.29, -0.71], [0.1, 1.36, 0.1])
  b.shape(tube, steel, [2.43, 4.96, -0.71], [0.17, 0.085, 0.17])
  // Operator cab and access rails.
  b.box(sun, -1.92, 2.61, 1.48, 2.47, 0.84, 1.65, paint)
  b.box(0x1d3947, -1.92, 3.87, 1.48, 2.39, 1.82, 1.6, glass)
  b.box(0x355d6b, -1.92, 4.29, 1.488, 2.4, 0.79, 1.611, glass)
  for (const z of [0.66, 2.29])
    for (const x of [-3.15, -1.79, -0.72]) b.box(dark, x, 3.84, z, 0.113, 2, 0.132)
  b.box(dark, -1.92, 4.79, 1.48, 2.55, 0.15, 1.78)
  b.box(shine, -1.92, 4.9, 1.48, 2.66, 0.14, 1.81, paint)
  b.box(sun, -1.95, 2.95, 2.32, 2.44, 0.15, 0.07, paint)
  b.box(dark, -1.04, 2.67, 2.32, 0.37, 0.09, 0.08)
  b.shape(tube, 0xff6216, [-1.24, 5.1, 2], [0.128, 0.29, 0.128], paint)
  for (const x of [-3.27, -0.55]) b.box(dark, x, 2.62, 2.48, 0.055, 1.14, 0.055)
  b.box(dark, -1.92, 3.17, 2.48, 2.79, 0.059, 0.059)
  b.box(steel, -1.92, 2.17, 2.3, 2.96, 0.13, 0.57)
  for (let i = 0; i < 3; i++) b.box(steel, -0.78, 1.3 + i * 0.28, 2.39, 0.86, 0.077, 0.32)
  // Four-chord lattice boom with alternating diagonals and cross braces.
  const point = (t: number, u: number, v: number): V3 => [
    -2.3 - (span - 2.3) * t + u * (0.68 - 0.24 * t),
    2.46 + (top - 2.46) * t + u * (0.28 - 0.18 * t),
    -0.21 * (1 - t) + v * (0.75 - 0.32 * t),
  ]
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      b.beam(sun, point(0, u, v), point(1, u, v), 0.205, paint)
      for (let i = 0; i < panels; i++) {
        const a = i / panels,
          c = (i + 1) / panels
        const k = i % 2 ? 1 : -1
        if (u === 1) b.beam(shine, point(a, k, v), point(c, -k, v), 0.114, paint)
        if (v === 1) b.beam(sun, point(a, u, -k), point(c, u, k), 0.099, paint)
        if (i % 2 === 0) {
          b.beam(sun, point(a, u, v), point(a, -u, v), 0.13, paint)
          b.beam(sun, point(a, u, v), point(a, u, -v), 0.13, paint)
        }
      }
    }
  for (const z of [-0.49, 0.49]) {
    b.beam(sun, [-span, top, z - 0.115], [-span, top, z + 0.115], 0.55, paint, true)
    b.beam(dark, [-span, top, z - 0.142], [-span, top, z + 0.142], 0.28, paint, true)
  }
  b.box(dark, -span, top, 0, 0.71, 0.59, 0.87)
  return b.build()
}
function weight(radius: number) {
  const b = new Batch(),
    r = radius
  b.shape(
    sphere,
    0x30363c,
    [0, 0, 0],
    [r, r, r],
    new T.MeshStandardMaterial({ roughness: 0.43, metalness: 0.32 }),
  )
  b.shape(
    new T.TorusGeometry(r * 0.995, 0.034, 8, 56),
    0x111417,
    [0, 0, 0],
    [1, 1, 1],
    paint,
    new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0)),
  )
  b.shape(new T.CylinderGeometry(0.9, 0.95, 1, 32), steel, [0, r * 0.95, 0], [0.53, 0.22, 0.53])
  b.shape(new T.TorusGeometry(0.235, 0.093, 10, 22), dark, [0, r + 0.25, 0], [1, 1, 1], paint)
  b.shape(tube, black, [0, r + 0.69, 0], [0.115, 0.6, 0.115])
  b.shape(tube, sun, [0, r + 0.92, 0], [0.185, 0.31, 0.185], paint)
  return b.build()
}
export class Machine {
  base = tracks()
  cab!: T.Group
  weight!: T.Group
  cable = new T.Mesh(tube, new T.MeshStandardMaterial({ color: 0x171c23 }))
  private scene: T.Scene
  private variants = new Map<string, { cab: T.Group; weight: T.Group }>()
  private key = ''
  private visible = true
  constructor(scene: T.Scene, rig: Rig = VARA.rig) {
    this.scene = scene
    const pad = new T.PlaneGeometry(10.3, 3.8)
    for (const z of [-1.72, 1.72]) {
      const shade = new T.Mesh(pad, shadow)
      shade.rotation.x = -Math.PI / 2
      shade.position.set(0, 0.026, z)
      this.base.add(shade)
    }
    scene.add(this.base, this.cable)
    this.configure(rig)
  }
  /** Reuse each boom variant when changing objective, including after rebuilding. */
  private configure(rig: Rig) {
    const key = [rig.chassis, rig.reach, rig.top, rig.radius].join(':')
    if (key === this.key) return
    if (this.cab) this.cab.visible = this.weight.visible = false
    let variant = this.variants.get(key)
    if (!variant) {
      const k = rig.chassis
      variant = {
        cab: craneBody(rig.reach / k, rig.top / k, 2 * Math.round(Math.hypot(rig.reach, rig.top) / k / 3.9)),
        weight: weight(rig.radius),
      }
      variant.cab.scale.setScalar(k)
      this.variants.set(key, variant)
      this.scene.add(variant.cab, variant.weight)
    }
    this.key = key
    this.cab = variant.cab
    this.weight = variant.weight
    this.base.scale.setScalar(rig.chassis)
    this.show(this.visible)
  }
  show(on: boolean) {
    this.visible = on
    this.base.visible = this.cab.visible = this.weight.visible = this.cable.visible = on
  }
  sync(crane: Crane) {
    this.configure(crane.rig)
    this.base.position.x = this.cab.position.x = crane.x
    this.base.position.z = this.cab.position.z = crane.z
    this.base.rotation.y = crane.heading
    this.cab.rotation.y = crane.yaw
    const a = crane.tip,
      b = crane.ball.translation()
    this.weight.position.copy(b)
    lineBetween(this.cable, b, a, 0.048)
    this.weight.quaternion.copy(this.cable.quaternion)
  }
}
