import * as T from 'three'
import { DIGGER as d } from '../config.ts'
import type { Excavator } from '../physics/excavator.ts'
import { Batch, cube, glass, lineBetween, paint, tube } from './batch.ts'
import { hazard, label, shadow } from './surfaces.ts'

const orange = 0xf87917,
  yellow = 0xffaa24,
  charcoal = 0x242b2c,
  black = 0x151b1c,
  steel = 0x505555,
  edge = 0x89887e,
  chrome = 0xc6ceca
const zAxis = new T.Vector3(0, 0, 1)
const badge = label('VD  230', '#fff2da', '#252c2c', 512, 136)
const maker = label('LLEVANT', '#fff0d4', '#c94916', 512, 110)

// Local forward is -X, matching the linkage in the physics module.
function profile(outline: ReadonlyArray<readonly [number, number]>, width: number, bevel = 0.024) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(-x, y)))
  const geo = new T.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  })
  return geo.translate(0, 0, -width / 2)
}
function plate(b: Batch, color: number, p: ReadonlyArray<readonly [number, number]>, depth: number, z = 0) {
  b.shape(profile(p, depth), color, [0, 0, z], [1, 1, 1], paint)
}
function pin(b: Batch, x: number, y: number, r: number, width: number) {
  b.beam(black, [-x, y, -width / 2], [-x, y, width / 2], r, paint, true)
  b.beam(edge, [-x, y, -width / 2 - 0.022], [-x, y, width / 2 + 0.022], r * 0.63, paint, true)
  b.beam(steel, [-x, y, -width / 2 - 0.04], [-x, y, width / 2 + 0.04], r * 0.36, paint, true)
}

const radius = 0.435,
  straight = 3.3,
  arc = radius * Math.PI,
  loop = 2 * (straight + arc)
const shoeCount = 40
class Treads {
  mesh = new T.InstancedMesh(
    cube,
    new T.MeshStandardMaterial({ color: 0x343838, roughness: 0.88 }),
    shoeCount * 4,
  )
  private temp = new T.Object3D()
  constructor() {
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
  }
  update(left: number, right: number) {
    const o = this.temp
    let index = 0
    for (const side of [-1, 1]) {
      const travel = side > 0 ? left : right
      for (let j = 0; j < shoeCount; j++) {
        // A rolling belt moves towards the rear along its ground contact.
        const t = ((((loop * j) / shoeCount + travel) % loop) + loop) % loop
        let x: number, y: number, a: number
        if (t < straight) {
          x = t - straight / 2
          y = -radius
          a = 0
        } else if (t < straight + arc) {
          a = (t - straight) / radius
          x = straight / 2 + radius * Math.sin(a)
          y = -radius * Math.cos(a)
        } else if (t < 2 * straight + arc) {
          x = 1.5 * straight + arc - t
          y = radius
          a = Math.PI
        } else {
          a = Math.PI + (t - 2 * straight - arc) / radius
          x = -straight / 2 + radius * Math.sin(a)
          y = -radius * Math.cos(a)
        }
        o.rotation.z = a
        for (const ridge of [false, true]) {
          const lift = ridge ? 0.068 : 0
          o.position.set(x + Math.sin(a) * lift, 0.544 + y - Math.cos(a) * lift, side * 1.03)
          o.scale.set(ridge ? 0.047 : (loop / shoeCount) * 0.94, ridge ? 0.055 : 0.104, ridge ? 0.77 : 0.79)
          o.updateMatrix()
          this.mesh.setMatrixAt(index++, o.matrix)
        }
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
function undercarriage() {
  const b = new Batch()
  b.box(charcoal, 0, 0.7, 0, 3.54, 0.59, 2.1)
  b.shape(tube, black, [0, 1.04, 0], [1.16, 0.22, 1.16])
  b.shape(tube, steel, [0, 1.16, 0], [1.18, 0.08, 1.18])
  for (const s of [-1, 1]) {
    const z = s * 1.03
    b.box(black, 0, 0.55, z, 3.28, 0.72, 0.68)
    b.box(steel, 0, 0.56, z, 3.21, 0.38, 0.72)
    for (let i = -3; i <= 3; i++) {
      const end = Math.abs(i) === 3,
        r = end ? 0.4 : 0.26,
        x = i * 0.55,
        y = end ? 0.54 : 0.41
      for (const [j, col] of [black, steel, charcoal, end ? orange : edge].entries()) {
        b.beam(
          col,
          [x, y, z - s * 0.32],
          [x, y, z + s * (0.37 + j * 0.013)],
          r * [1, 0.82, 0.62, 0.27][j],
          paint,
          true,
        )
      }
    }
    for (let j = -4; j <= 4; j++) b.box(edge, j * 0.33, 0.79, z + s * 0.37, 0.067, 0.056, 0.03)
  }
  const group = b.build()
  const pad = new T.Mesh(new T.PlaneGeometry(7.5, 5.6), shadow)
  pad.rotation.x = -Math.PI / 2
  pad.position.y = 0.024
  group.add(pad)
  return group
}

function house() {
  const b = new Batch()
  b.box(black, 0.12, 1.29, 0, 4.13, 0.22, 2.77)
  b.box(orange, 0.12, 1.51, 0, 4.22, 0.28, 2.8, paint)
  b.box(charcoal, 0.64, 1.94, -0.44, 2.91, 0.73, 1.72)
  b.box(orange, 1.11, 2.15, 0, 1.91, 1.21, 2.7, paint)
  b.box(orange, 2.06, 2.02, 0, 0.58, 1.13, 2.56, paint)
  b.box(black, 2.36, 1.71, 0, 0.06, 0.36, 2.51)
  b.box(0xffffff, 2.4, 1.72, 0, 0.04, 0.22, 2.47, hazard)
  b.box(black, 2.37, 2.19, 0, 0.05, 0.39, 2.44)
  b.box(0xffffff, 2.41, 2.19, 0, 0.03, 0.28, 1.26, badge)
  b.box(steel, 1.3, 2.79, 0, 1.41, 0.1, 2.35)
  b.shape(tube, black, [1.58, 3.07, -0.7], [0.085, 0.57, 0.085])
  b.shape(tube, steel, [1.58, 3.34, -0.7], [0.118, 0.07, 0.118])
  for (const s of [-1, 1]) {
    b.box(0xffffff, 1.56, 2.03, s * 1.363, 1.1, 0.42, 0.045, badge)
    for (let j = 0; j < 8; j++) b.box(charcoal, 0.34 + j * 0.074, 2.13, s * 1.362, 0.045, 0.66, 0.03)
    b.box(0xe63c26, 2.41, 2.46, 0.92 * s, 0.04, 0.1, 0.25)
    b.box(0xffffff, -1.62, 1.5, s * 1.415, 0.57, 0.19, 0.04, hazard)
    for (const x of [0.58, 1.85]) b.box(black, x, 3.06, 1.12 * s, 0.05, 0.63, 0.05)
    for (const y of [3.05, 3.36]) b.box(charcoal, 1.21, y, 1.12 * s, 1.3, 0.047, 0.047)
  }
  // Open frame, handrails, step, seat and controls. Glazing is separate for the driver's view.
  b.box(charcoal, -0.91, 1.78, 0.86, 1.95, 0.31, 1.16)
  b.box(orange, -0.88, 1.94, 0.86, 1.86, 0.13, 1.17, paint)
  for (const z of [0.29, 1.43]) {
    for (const x of [-1.77, -0.15]) b.box(black, x, 2.72, z, 0.075, 1.57, 0.08)
    b.box(steel, -0.94, 3.39, z, 1.74, 0.07, 0.085)
    b.box(steel, -0.94, 2.01, z, 1.74, 0.09, 0.08)
  }
  b.box(black, -0.17, 2.69, 0.86, 0.06, 1.46, 1.08)
  b.box(charcoal, -0.91, 3.51, 0.86, 1.93, 0.16, 1.34)
  b.box(yellow, -0.98, 3.61, 0.86, 2.02, 0.087, 1.35, paint)
  b.box(black, -0.83, 2.13, 0.86, 0.69, 0.34, 0.58)
  b.box(steel, -0.45, 2.48, 0.86, 0.14, 0.77, 0.57)
  b.box(charcoal, -1.69, 2.06, 0.86, 0.2, 0.17, 1.1)
  for (const z of [0.5, 1.22]) {
    b.box(charcoal, -1.13, 2.16, z, 0.63, 0.34, 0.137)
    b.beam(steel, [-1.28, 2.28, z], [-1.36, 2.48, z], 0.024, paint, true)
    b.box(black, -1.36, 2.49, z, 0.082, 0.095, 0.075)
    b.box(0xfff0cc, -1.98, 3.49, z, 0.095, 0.12, 0.19)
  }
  b.box(charcoal, -1.63, 2.39, 1.26, 0.12, 0.4, 0.29)
  b.box(0x5baab4, -1.56, 2.41, 1.26, 0.024, 0.22, 0.215, glass)
  for (let i = 0; i < 3; i++)
    b.box(i === 2 ? 0xffbe28 : 0x9fe0c0, -1.56, 2.26, 1.2 + 0.06 * i, 0.026, 0.025, 0.032)
  b.box(steel, -0.85, 1.24, 1.52, 1.21, 0.101, 0.21)
  b.box(black, -1.54, 1.91, 1.51, 0.045, 1.3, 0.045)
  b.box(black, -1.54, 2.55, 1.48, 0.05, 0.05, 0.16)
  b.shape(tube, black, [-0.39, 3.69, 0.57], [0.11, 0.1, 0.11])
  b.shape(tube, 0xff6a00, [-0.39, 3.82, 0.57], [0.09, 0.19, 0.09], paint)
  b.box(charcoal, -0.39, 2.13, -1.15, 1.47, 1.05, 0.48)
  for (let j = 0; j < 8; j++) b.box(steel, -0.92 + 0.14 * j, 2.15, -1.4, 0.07, 0.57, 0.03)
  b.box(orange, -0.43, 2.68, -1.14, 1.44, 0.05, 0.5)
  return b.build()
}

function boom() {
  const b = new Batch()
  plate(
    b,
    orange,
    [
      [-0.2, 0.15],
      [1.63, 0.88],
      [2.43, 0.78],
      [d.boom + 0.14, 0.14],
      [d.boom + 0.12, -0.17],
      [2.22, 0.12],
      [1.58, 0.15],
      [0.06, -0.32],
    ],
    0.53,
  )
  for (const s of [-1, 1]) {
    const z = s * 0.3
    b.beam(yellow, [-0.1, 0.09, z], [-1.71, 0.76, z], 0.062)
    b.beam(yellow, [-1.71, 0.76, z], [-4.5, 0.1, z], 0.062)
    b.box(0xffffff, -1.73, 0.46, z, 1.39, 0.26, 0.044, maker)
    for (const y of [0.82, 0.93])
      b.beam(black, [-1.74, y, z], [-4.54, 0.18 + (y - 0.82), z], 0.024, paint, true)
  }
  pin(b, 0, 0, 0.24, 0.8)
  pin(b, 1.97, 0.14, 0.19, 0.89)
  pin(b, d.boom, 0, 0.205, 0.78)
  return b.build()
}
function stick() {
  const b = new Batch()
  plate(
    b,
    yellow,
    [
      [-0.54, 0.24],
      [-0.41, -0.32],
      [0.56, -0.27],
      [d.stick + 0.09, -0.13],
      [d.stick + 0.1, 0.12],
      [0.48, 0.3],
      [-0.21, 0.41],
    ],
    0.39,
  )
  for (let s of [-1, 1]) {
    b.beam(orange, [-0.33, 0.27, s * 0.21], [-d.stick, 0.09, s * 0.21], 0.06)
    b.box(0xffffff, -1.02, 0, s * 0.213, 0.56, 0.25, 0.02, hazard)
  }
  pin(b, -0.29, 0.19, 0.127, 0.53)
  pin(b, d.stick, 0, 0.14, 0.66)
  return b.build()
}
function scoop() {
  const b = new Batch()
  const side = profile(d.profile, 0.069, 0.012)
  for (const s of [-1, 1]) {
    b.shape(side, steel, [0, 0, (s * d.width) / 2], [1, 1, 1], paint)
    b.beam(edge, [-0.1, 0, s * 0.89], [-1.11, -0.5, s * 0.89], 0.067)
  }
  for (let i = 1; i < d.profile.length - 1; i++) {
    const [u, v] = d.profile[i - 1],
      [x, y] = d.profile[i]
    const q = new T.Quaternion().setFromAxisAngle(zAxis, -Math.atan2(y - v, x - u))
    b.shape(
      cube,
      steel,
      [-(u + x) / 2, (y + v) / 2, 0],
      [Math.hypot(x - u, y - v) + 0.054, 0.116, d.width],
      paint,
      q,
    )
  }
  for (let i = -3; i <= 3; i++) {
    b.beam(edge, [-1.16, -0.45, i * 0.245], [-1.28, -0.83, i * 0.245], 0.125, paint)
    b.box(black, -1.19, -0.52, i * 0.245, 0.16, 0.17, 0.164)
  }
  pin(b, 0, 0, 0.14, 0.86)
  b.beam(orange, [0, 0, 0], [-0.33, 0.5, 0], 0.2, paint)
  pin(b, 0.33, 0.5, 0.122, 0.37)
  return b.build()
}

const rodMaterial = new T.MeshStandardMaterial({ color: chrome, metalness: 0.44, roughness: 0.23 })
const sleeveMaterial = new T.MeshStandardMaterial({ color: charcoal, roughness: 0.55 })
const capMaterial = new T.MeshStandardMaterial({ color: orange, roughness: 0.45 })
class Piston {
  barrel = new T.Mesh(tube, sleeveMaterial)
  rod = new T.Mesh(tube, rodMaterial)
  collar = new T.Mesh(tube, capMaterial)
  constructor(parent: T.Group) {
    parent.add(this.barrel, this.rod, this.collar)
    this.barrel.castShadow = this.rod.castShadow = true
  }
  sync(a: T.Vector3, b: T.Vector3, span: number, r: number) {
    const len = a.distanceTo(b)
    const end = a.clone().lerp(b, Math.min(span / len, 0.85))
    lineBetween(this.barrel, a, end, r)
    lineBetween(this.rod, end, b, r * 0.63)
    lineBetween(this.collar, end.clone().lerp(a, 0.088), end, r * 1.11)
  }
}
function joint(f: number, h: number, angle: number, u: number, v: number, z: number) {
  return new T.Vector3(
    -f - u * Math.cos(angle) + v * Math.sin(angle),
    h + u * Math.sin(angle) + v * Math.cos(angle),
    z,
  )
}

export class ExcavatorView {
  group = new T.Group()
  private base = undercarriage()
  private body = house()
  private arm = boom()
  private forearm = stick()
  private bucket = scoop()
  private tracks = new Treads()
  private glazing = new T.Mesh(
    cube,
    new T.MeshStandardMaterial({
      color: 0x2d6171,
      roughness: 0.23,
      metalness: 0.27,
      transparent: true,
      opacity: 0.76,
    }),
  )
  private pistons = Array.from({ length: 4 }, () => new Piston(this.body))
  constructor(scene: T.Object3D) {
    this.glazing.position.set(-0.94, 2.71, 0.86)
    this.glazing.scale.set(1.63, 1.43, 1.104)
    this.body.add(this.glazing, this.arm, this.forearm, this.bucket)
    this.base.add(this.tracks.mesh)
    this.group.add(this.base, this.body)
    this.group.visible = false
    scene.add(this.group)
  }
  sync(e: Excavator, inside: boolean) {
    this.group.visible = e.active
    if (!e.active) return
    this.glazing.visible = !inside
    this.group.position.set(e.x, 0, e.z)
    this.base.rotation.y = e.heading
    this.body.rotation.y = e.yaw
    this.tracks.update(e.leftTrack, e.rightTrack)
    const p = e.pose
    this.arm.position.set(-d.pivot, d.height, d.offset)
    this.arm.rotation.z = -e.boom
    this.forearm.position.set(-p.joint, p.jointY, d.offset)
    this.forearm.rotation.z = -p.stick
    this.bucket.position.set(-p.pin, p.pinY, d.offset)
    this.bucket.rotation.z = -p.angle
    for (const i of [0, 1]) {
      const z = d.offset + (i ? 1 : -1) * 0.39
      this.pistons[i].sync(
        new T.Vector3(-1.71, 1.76, z),
        joint(d.pivot, d.height, e.boom, 1.97, 0.14, z),
        0.87,
        0.094,
      )
    }
    this.pistons[2].sync(
      joint(d.pivot, d.height, e.boom, 1.69, 0.87, d.offset),
      joint(p.joint, p.jointY, p.stick, -0.29, 0.19, d.offset),
      1.85,
      0.099,
    )
    this.pistons[3].sync(
      joint(p.joint, p.jointY, p.stick, 0.38, 0.32, d.offset),
      joint(p.pin, p.pinY, p.angle, 0.33, 0.5, d.offset),
      1.76,
      0.083,
    )
  }
}
