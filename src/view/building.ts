import * as T from 'three'
import { GAME, random } from '../config.ts'
import type { Simulation } from '../physics/simulation.ts'
import { materials } from '../physics/materials.ts'
import { Batch, cube, glass, nullPose, tube } from './batch.ts'
import type { Tie } from '../physics/structure.ts'
import { drawSolid, Ties } from './solids.ts'
import { bricks } from './surfaces.ts'

const frame = 0xefe3c9,
  iron = 0x394147
const pos = new T.Vector3(),
  q = new T.Quaternion(),
  scale = new T.Vector3(1, 1, 1)

export class Building {
  batch = new Batch()
  chips = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), GAME.maxChips)
  poses: T.Matrix4[] = []
  cracked: boolean[] = []
  /** Pieces to redraw: those in motion, or that have just changed or come to rest. */
  private moved: boolean[] = []
  private live: boolean[] = []
  private hidden: boolean[] = []
  private ties?: Ties
  constructor(scene: T.Object3D, sim: Simulation, ties: Tie[] = []) {
    const b = this.batch,
      randomize = random(9)
    for (const p of sim.structure.parts) {
      this.poses.push(new T.Matrix4())
      b.owner = p.id
      const { x, y, z } = p.size
      const side = Math.abs(p.face) === 2
      b.origin(0, 0, 0, side ? (Math.sign(p.face) * Math.PI) / 2 : p.face < 0 ? Math.PI : 0)
      if (p.solid) {
        drawSolid(b, p)
        continue
      }
      const w = side ? z : x,
        d = side ? x : z
      if (p.material === 'brick') {
        b.box(0xffffff, 0, 0, 0, w, y, d, bricks(w, y))
        if (p.kind === 'sill') b.box(frame, 0, y / 2 - 0.043, 0.06, w - 0.05, 0.094, 0.28)
        if (w > 2 && p.kind === 'pier' && p.level % 2 === 1) {
          b.box(0xe4ddca, 0.35, 0.42, 0.3, 1, 0.62, 0.43)
          b.box(0x696b65, 0.48, 0.42, 0.52, 0.57, 0.53, 0.04)
          for (let k = -3; k <= 3; k++) b.box(frame, 0.48, 0.42 + k * 0.07, 0.55, 0.57, 0.022, 0.03)
          b.beam(iron, [0, 0.1, 0.25], [0, -0.55, 0.25], 0.045)
          b.beam(iron, [0, -0.55, 0.25], [-1, -0.55, 0.22], 0.045)
        }
      } else if (p.kind === 'window') {
        b.box(randomize() > 0.42 ? 0x305369 : 0x273b4d, 0, 0, 0, w, y, d, glass)
        b.box(0x537283, 0, y * 0.225, 0.047, w, y * 0.45, 0.022, glass)
        for (const i of [-1, 0, 1]) b.box(frame, i * (w / 2 - 0.04), 0, 0.06, 0.076, y, 0.12)
        for (const i of [-1, 1]) b.box(frame, 0, i * (y / 2 - 0.04), 0.06, w, 0.08, 0.12)
        b.box(frame, 0, y / 2 - 0.11, 0.103, w, 0.21, 0.17)
        if (randomize() > 0.42) {
          const down = Math.round(randomize() * 9) + 1
          for (let i = 0; i < down; i++)
            b.box(i % 2 ? 0xb3a99a : 0xc2b7a5, 0, y / 2 - 0.256 - i * 0.09, 0.116, w - 0.04, 0.087, 0.052)
        }
      } else if (p.kind === 'balcony') {
        b.box(frame, 0, 0, 0, w, y, d)
        for (const height of [0.21, 1.05]) {
          b.box(iron, 0, height, 0.53, w, 0.06, 0.06)
          for (const s of [-1, 1]) b.box(iron, s * (w / 2 - 0.03), height, 0, 0.065, 0.06, d)
        }
        for (let i = -8; i <= 8; i++) b.box(iron, (i * (w - 0.08)) / 16, 0.59, 0.53, 0.032, 0.94, 0.04)
        for (const s of [-1, 1])
          for (let i = 0; i < 5; i++)
            b.box(iron, s * (w / 2 - 0.03), 0.59, -0.48 + i * 0.19, 0.036, 0.94, 0.036)
        if (p.level === 2 || (p.level === 3 && p.pos.x < -8)) {
          const green = 0x21736a
          for (let i = -6; i <= 6; i++) {
            const color = i % 2 ? 0xeee1c1 : green
            b.beam(color, [i * 0.2, 2.85, -0.58], [i * 0.2, 2.52, 0.46], 0.201)
            b.box(color, i * 0.2, 2.4, 0.46, 0.201, 0.19, 0.075)
          }
        }
        if (p.level === 1) {
          b.box(0xb9b4a9, 0.69, 0.43, 0.09, 1, 0.68, 0.5)
          for (let i = -4; i <= 4; i++) b.box(iron, 0.7, 0.42 + i * 0.06, 0.35, 0.8, 0.025, 0.02)
        }
      } else {
        const color = p.kind === 'column' ? 0xe1ccb1 : p.kind === 'floor' ? 0xd4c4ae : frame
        b.box(color, 0, 0, 0, w, y, d)
        if (p.kind === 'parapet') b.box(0xb5aa98, 0, y / 2, 0, w, 0.088, 0.29)
        if (p.kind === 'roof') {
          b.box(0xbbad97, 0, 1.04, 0, 3.15, 0.17, 3.15)
          b.box(0x565e60, 0.32, -0.1, 1.42, 0.97, 1.8, 0.09)
          b.shape(tube, 0x646c69, [-0.54, 1.59, 0], [0.62, 1, 0.62])
          b.shape(tube, iron, [-0.54, 2.1, 0], [0.64, 0.09, 0.64])
          b.box(iron, 1, 2.3, 0.15, 0.046, 2.55, 0.046)
          for (let i = 0; i < 3; i++) b.box(iron, 1, 3 + i * 0.25, 0.15, 0.95 + i * 0.36, 0.036, 0.04)
        }
      }
    }
    scene.add(b.build(true, true), this.chips)
    this.chips.castShadow = this.chips.receiveShadow = true
    this.chips.frustumCulled = false
    if (ties.length) this.ties = new Ties(scene, ties)
    this.sync(sim, true)
  }

  /** Bodies in motion skip culling; a building at rest away from the work can use it. */
  rest(on: boolean) {
    this.batch.group.traverse((o) => {
      if (!(o instanceof T.InstancedMesh)) return
      o.frustumCulled = on
      o.boundingSphere = null
    })
  }

  sync(sim: Simulation, force = false) {
    for (const p of sim.structure.parts) {
      const b = sim.bodies[p.id],
        m = this.poses[p.id]
      const cracked = p.state === 'cracked', live = !!b && b.isDynamic() && !b.isSleeping()
      const gone = !b && this.live[p.id] !== undefined && !this.hidden[p.id]
      this.moved[p.id] = force || live || this.live[p.id] || gone || this.cracked[p.id] !== cracked
      this.hidden[p.id] = !b
      this.live[p.id] = live
      this.cracked[p.id] = cracked
      if (!this.moved[p.id]) continue
      if (!b) m.copy(nullPose)
      else if (b.isFixed()) m.makeTranslation(p.pos.x, p.pos.y, p.pos.z)
      else m.compose(pos.copy(b.translation()), q.copy(b.rotation()), scale)
    }
    this.batch.update(this.poses, this.cracked, this.moved)
    this.ties?.sync(sim)
    const mesh = this.chips
    mesh.count = sim.chips.length
    sim.chips.forEach(({ body, size, material }, i) => {
      mesh.setMatrixAt(
        i,
        chipMatrix.compose(pos.copy(body.translation()), q.copy(body.rotation()), chipSize.copy(size)),
      )
      mesh.setColorAt(i, chipColor.setHex(materials[material].color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
}
const chipMatrix = new T.Matrix4(),
  chipSize = new T.Vector3(),
  chipColor = new T.Color()
