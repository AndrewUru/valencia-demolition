import * as T from 'three'
import type { Point } from '../config.ts'

export const cube = new T.BoxGeometry()
export const tube = new T.CylinderGeometry(1, 1, 1, 12)
export const cone = new T.CylinderGeometry(0.22, 1, 1, 12)
export const rock = new T.DodecahedronGeometry(1)
export const sphere = new T.SphereGeometry(1, 36, 26)
export const solid = new T.MeshStandardMaterial({ roughness: 0.82 })
export const paint = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.18 })
export const glass = new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.3 })
const up = new T.Vector3(0, 1, 0)
const yAxis = new T.Vector3(0, 1, 0)
type Slot = { local: T.Matrix4; color: T.Color; owner: number }
type Bin = { geo: T.BufferGeometry; mat: T.Material; slots: Slot[]; mesh?: T.InstancedMesh }
export const nullPose = new T.Matrix4().makeScale(0, 0, 0)
const temp = new T.Matrix4()
export type V3 = [number, number, number]
export class Batch {
  group = new T.Group()
  private bins = new Map<string, Bin>()
  owner = -1
  frame = new T.Matrix4()
  origin(x = 0, y = 0, z = 0, yaw = 0) {
    this.frame.makeRotationY(yaw).setPosition(x, y, z)
  }
  shape(
    geo: T.BufferGeometry,
    color: number,
    at: V3,
    scale: V3,
    mat: T.Material = solid,
    rotation: T.Quaternion | number = 0,
  ) {
    const key = geo.uuid + mat.uuid
    let bin = this.bins.get(key)
    if (!bin) {
      bin = { geo, mat, slots: [] }
      this.bins.set(key, bin)
    }
    const q = typeof rotation === 'number' ? new T.Quaternion().setFromAxisAngle(yAxis, rotation) : rotation
    const local = new T.Matrix4()
      .compose(new T.Vector3(...at), q, new T.Vector3(...scale))
      .premultiply(this.frame)
    bin.slots.push({ local, color: new T.Color(color), owner: this.owner })
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material = solid, yaw = 0) {
    this.shape(cube, color, [x, y, z], [w, h, d], mat, yaw)
  }
  beam(color: number, a: V3, b: V3, r: number, mat: T.Material = solid, round = false) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const len = v.length()
    this.shape(
      round ? tube : cube,
      color,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [r, len, r],
      mat,
      new T.Quaternion().setFromUnitVectors(up, v.normalize()),
    )
  }
  build(shadow = true, moving = false) {
    for (const bin of this.bins.values()) {
      const mesh = new T.InstancedMesh(bin.geo, bin.mat, bin.slots.length)
      bin.mesh = mesh
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      mesh.frustumCulled = !moving
      if (moving) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      bin.slots.forEach((s, i) => {
        mesh.setMatrixAt(i, s.local)
        mesh.setColorAt(i, s.color)
      })
      this.group.add(mesh)
    }
    return this.group
  }
  /** Without `moved`, every piece is written again. */
  update(poses: T.Matrix4[], tint?: boolean[], moved?: boolean[]) {
    for (const { mesh, slots } of this.bins.values()) {
      if (!mesh) continue
      let changed = false
      slots.forEach((s, i) => {
        if (moved && !moved[s.owner]) return
        changed = true
        mesh.setMatrixAt(i, temp.multiplyMatrices(poses[s.owner], s.local))
        if (tint) mesh.setColorAt(i, tint[s.owner] ? shade.copy(s.color).multiplyScalar(0.62) : s.color)
      })
      if (!changed) continue
      mesh.instanceMatrix.needsUpdate = true
      if (tint && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
const shade = new T.Color()
const dir = new T.Vector3()
export function lineBetween(o: T.Object3D, a: Point, b: Point, r: number) {
  dir.set(b.x - a.x, b.y - a.y, b.z - a.z)
  o.scale.set(r, dir.length(), r)
  o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  o.quaternion.setFromUnitVectors(up, dir.normalize())
}
