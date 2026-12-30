import * as T from 'three'
import type { XY } from '../geo/projection.ts'
import { toComplex, toLocal } from '../mission/frame.ts'
import { nordFrame } from '../mission/nord.ts'
import { LOW, RING, SEATS, TALL, TORERO } from '../mission/quarter.ts'
import { box, extrude, regular } from '../mission/solid.ts'
import { Relief } from './facades.ts'
import { bench, coat, floor, lamp, rect } from './plaza.ts'

/** Tall lamp post of the station square: stone foot, iron shaft and a crown of lanterns. */
function monumental() {
  const r = new Relief(), iron = 0x2f4a42, stone = 0xc9bfa9, glow = 0xf1e6c6, ring = (k: number, x = 0, z = 0) => regular(x, z, k, 8)
  r.add(stone, extrude(ring(1.5), 0, 0.4), extrude(ring(1.15), 0.4, 1), extrude(ring(0.8), 1, 2.6, ring(0.6)), extrude(ring(0.75), 2.6, 2.85))
  r.add(iron, extrude(ring(0.34), 2.85, 5, ring(0.2)), extrude(ring(0.17), 5, 10.6, ring(0.12)), extrude(ring(0.3), 4.9, 5.2), extrude(ring(0.26), 7.8, 8.05))
  for (const [y, k, n] of [[8, 1.5, 6], [10.4, 0.8, 3]] as const) for (const [x, z] of regular(0, 0, k, n, 0.3)) {
    const l = Math.hypot(x, z), u = x / l, v = z / l
    r.add(iron, extrude([[-v * 0.05, u * 0.05], [x - v * 0.05, z + u * 0.05], [x + v * 0.05, z - u * 0.05], [v * 0.05, -u * 0.05]], y - 0.12, y), extrude(ring(0.05, x, z), y - 0.1, y + 0.25), extrude(ring(0.24, x, z), y + 0.8, y + 1.05, ring(0.05, x, z)))
    r.add(glow, extrude(ring(0.13, x, z), y + 0.25, y + 0.8, ring(0.23, x, z)))
  }
  r.add(iron, extrude(ring(0.1), 10.6, 12, ring(0.02)))
  return r.geometry()
}
function torero() {
  const r = new Relief(), { x, z } = TORERO, sq = (k: number): XY[] => rect(x - k, x + k, z - k, z + k), bronze = 0x4a4436, cape = 0x5b4a3a
  r.add(0xb8ad9b, extrude(sq(1.3), 0, 0.25)); r.add(0xc9c0b0, extrude(sq(0.85), 0.25, 1.45)); r.add(0xb8ad9b, extrude(sq(0.95), 1.45, 1.6))
  for (const e of [-0.16, 0.2]) r.add(bronze, extrude(regular(x + e * 0.5, z + e, 0.11, 6), 1.6, 2.5, regular(x + e * 0.3, z + e * 0.6, 0.15, 6)))
  r.add(bronze, extrude(regular(x, z, 0.22, 8), 2.45, 3.15, regular(x, z, 0.3, 8)), extrude(regular(x, z, 0.3, 8), 3.15, 3.28, regular(x, z, 0.1, 8)), extrude(regular(x, z, 0.13, 8), 3.26, 3.56, regular(x, z, 0.12, 8)), box(x - 0.24, x + 0.24, 3.48, 3.56, z - 0.13, z + 0.13))
  r.add(bronze, box(x, x + 0.75, 2.95, 3.08, z - 0.36, z - 0.24), box(x, x + 0.7, 2.85, 2.98, z + 0.24, z + 0.36)); r.add(cape, box(x + 0.72, x + 0.78, 1.75, 3.02, z - 0.55, z + 0.5))
  return r
}
type Prop = { mesh: T.InstancedMesh; list: { x: number; z: number; yaw: number; down: boolean }[]; tall: boolean }
/** Paving, lamps, benches and statue between the station, the bullring and the carrer de Xàtiva. */
export class QuarterView {
  readonly group = new T.Group()
  private props: Prop[] = []
  constructor() {
    this.group.position.set(nordFrame.origin[0], 0, nordFrame.origin[1])
    this.group.rotation.y = nordFrame.yaw
    this.group.name = 'quarter'
    const round = (r: number) => regular(RING[0], RING[1], r, 48) as XY[]
    this.group.add(
      floor([[0xb9b0a4, 0.8, [[-3, -37], [50, -37], [53, 0], [50, 37], [-3, 37]]], [0xb9b0a4, 0.8, round(57)], [0xb9b0a4, 0.8, [[-20, 36], [40, 36], [36, 62], [-20, 62]]]], -0.075, 1.15),
      floor([[0xcdb79d, 0.4, rect(5, 14, -36, 36)], [0xcdb79d, 0.4, rect(14, 50, -5, 5)], [0xc4a58c, 0.4, round(51.5)], [0x8f8a80, 0.5, regular(TALL[0][0], TALL[0][1], 3, 16) as XY[]], [0x8f8a80, 0.5, regular(TALL[1][0], TALL[1][1], 3, 16) as XY[]]], -0.06, 1.2))
    const statue = new T.Mesh(torero().geometry(), coat)
    statue.castShadow = true
    this.group.add(statue)
    this.prop(monumental(), TALL.map(([x, z]) => [x, z, 0]), true)
    this.prop(lamp(), LOW.map(([x, z], i) => [x, z, i]), true)
    this.prop(bench(), SEATS, false)
    this.restore()
  }
  private prop(geo: T.BufferGeometry, list: [number, number, number][], tall: boolean) {
    const mesh = new T.InstancedMesh(geo, coat, list.length)
    mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    this.props.push({ mesh, list: list.map(([x, z, yaw]) => ({ x, z, yaw, down: false })), tall })
  }
  private set(p: Prop, i: number) {
    const { x, z, yaw, down } = p.list[i], q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
    if (down && p.tall) q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - 0.05))
    p.mesh.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(x, down && p.tall ? 0.25 : 0, z), q, new T.Vector3(1, down && !p.tall ? 0.12 : 1, 1)))
    p.mesh.instanceMatrix.needsUpdate = true
  }
  /** Whatever stands under the machine is flattened. Coordinates are those of the map. */
  fell(x: number, z: number, reach: number) {
    const [u, v] = toLocal(nordFrame, x, z)
    if (Math.hypot(u, v - 40) > 170) return false
    let hit = false
    for (const p of this.props) p.list.forEach((o, i) => {
      if (o.down || Math.hypot(o.x - u, o.z - v) > reach + 0.5) return
      o.down = hit = true
      this.set(p, i)
    })
    return hit
  }
  /** Lamp posts still standing, on the map. */
  get lights(): XY[] { return this.props.slice(0, 2).flatMap((p) => p.list.filter((o) => !o.down).map((o) => toComplex(nordFrame, o.x, o.z))) }
  restore() {
    for (const p of this.props) { p.list.forEach((o, i) => { o.down = false; this.set(p, i) }); p.mesh.computeBoundingSphere() }
  }
}
