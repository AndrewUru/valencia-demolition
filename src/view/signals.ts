import * as T from 'three'
import type { Network } from '../traffic/network.ts'
import type { Approach, Light, Signals } from '../traffic/signals.ts'
import { shine } from './air.ts'
import { Kit, matt } from './kit.ts'

const MAX = 120, REACH = 340
/** From top to bottom: colour when lit, and the lens when it is not. */
const LAMPS: [Light, number, number][] = [['red', 0xff2a1c, 0x3a0d0a], ['amber', 0xffa51e, 0x3a2608], ['green', 0x2cf07c, 0x08301a]]
type Post = { a: Approach; x: number; z: number; heading: number; tall: boolean; width: number; line: { x: number; z: number } }

/** Posts beside the stop line. On wide streets an arm holds a second head over the lanes. */
export class SignalsView {
  readonly group = new T.Group()
  private signals: Signals
  private posts: Post[] = []
  private near: Post[] = []
  private low: T.InstancedMesh
  private high: T.InstancedMesh
  private lines = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: 0xe9e5d7, polygonOffset: true, polygonOffsetFactor: -3 }), MAX)
  private lamps = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.1, 0.03, 14).rotateZ(Math.PI / 2), shine(new T.MeshBasicMaterial({ toneMapped: false })), MAX * 6)
  private at = { x: Infinity, z: Infinity }
  private shown = ''
  private tint = new T.Color()
  /** `clear` tells whether a post fits at a point of the map. */
  constructor(signals: Signals, net: Network, clear: (x: number, z: number) => boolean) {
    this.signals = signals
    for (const a of signals.approaches) {
      const lanes = net.of[a.link], lane = lanes.at(-1)!, s = lane.path.length - lane.stop, p = lane.path.at(s), heading = Math.atan2(p.dz, -p.dx)
      const spot = [2.5, 3.1, 3.9, 4.8].flatMap((w) => [0, 2.5, 5].map((back) => ({ x: p.x - p.dz * w - p.dx * back, z: p.z + p.dx * w - p.dz * back }))).find((q) => clear(q.x, q.z))
      if (!spot) continue
      const width = lanes.length * 3.3, mid = net.middles[a.link].at(net.middles[a.link].length - lane.stop)
      this.posts.push({ a, ...spot, heading, tall: lanes.length > 1, width, line: { x: mid.x + mid.dx * 0.3, z: mid.z + mid.dz * 0.3 } })
    }
    const steel = 0x3f474a, box = 0x15181a, make = (tall: boolean) => {
      const kit = new Kit(matt), holder = new T.Group(), head = (x: number, y: number, z: number) => {
        kit.block(box, x, y, z, 0.2, 0.92, 0.32)
        for (const dy of [0.29, 0, -0.29]) kit.chip(box, x + 0.17, y + dy + 0.12, z, 0.18, 0.02, 0.25)
      }
      kit.rod(steel, [0, -0.05, 0], [0, tall ? 5.9 : 2.7, 0], tall ? 0.09 : 0.055, matt, tall ? 0.07 : 0.055, 10).rod(steel, [0, -0.05, 0], [0, 0.35, 0], 0.13, matt, 0.11, 10)
      head(0.06, 2.45, 0)
      if (tall) { kit.rod(steel, [0, 5.8, 0], [0, 6.0, ARM], 0.06, matt, 0.045, 8); head(0.06, 5.55, ARM) }
      kit.build(holder)
      return (holder.children[0] as T.Mesh).geometry
    }
    this.low = new T.InstancedMesh(make(false), matt, MAX)
    this.high = new T.InstancedMesh(make(true), matt, MAX)
    this.lamps.setColorAt(0, this.tint)
    for (const m of [this.low, this.high, this.lines, this.lamps]) { m.frustumCulled = false; m.count = 0; this.group.add(m) }
    this.low.castShadow = this.high.castShadow = true
    this.lines.renderOrder = 1.8
    this.group.name = 'traffic-lights'
  }
  get count() { return this.posts.length }
  update(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) > 50) { this.at = { x, z }; this.place(x, z) }
    const state = this.near.map((p) => this.signals.colour(p.a)[0]).join('')
    if (state === this.shown) return
    this.shown = state
    let i = 0
    for (const p of this.near) {
      const now = this.signals.colour(p.a)
      for (let n = 0; n < (p.tall ? 2 : 1); n++) for (const [light, on, off] of LAMPS) this.lamps.setColorAt(i++, this.tint.setHex(light === now ? on : off))
    }
    this.lamps.instanceColor!.needsUpdate = true
  }
  private place(x: number, z: number) {
    this.near = this.posts.filter((p) => Math.hypot(p.x - x, p.z - z) < REACH).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, MAX)
    this.shown = ''
    const pose = new T.Matrix4(), local = new T.Matrix4()
    this.low.count = this.high.count = this.lines.count = this.lamps.count = 0
    for (const p of this.near) {
      pose.makeRotationY(p.heading).setPosition(p.x, 0, p.z)
      const m = p.tall ? this.high : this.low
      m.setMatrixAt(m.count++, pose)
      for (const [y, side] of p.tall ? [[2.45, 0], [5.55, ARM]] : [[2.45, 0]])
        for (const dy of [0.29, 0, -0.29]) this.lamps.setMatrixAt(this.lamps.count++, local.makeTranslation(0.17, y + dy, side).premultiply(pose))
      this.lines.setMatrixAt(this.lines.count++, local.makeRotationY(p.heading).scale(new T.Vector3(0.4, 1, p.width - 0.3)).setPosition(p.line.x, -0.028, p.line.z))
    }
    for (const m of [this.low, this.high, this.lines, this.lamps]) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0 }
  }
}
/** Reach of the arm over the lanes, which lie to the left of the post. */
const ARM = 3.6
