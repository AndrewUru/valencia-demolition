import * as T from 'three'
import { GAME } from '../config.ts'
import type { Simulation } from '../physics/simulation.ts'
import { materials } from '../physics/materials.ts'
import { Batch, cube, nullPose } from './batch.ts'
import type { Tie } from '../physics/structure.ts'
import { drawSolid, Ties } from './solids.ts'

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
    const b = this.batch
    for (const p of sim.structure.parts) {
      this.poses.push(new T.Matrix4())
      b.owner = p.id
      drawSolid(b, p)
    }
    for (const p of sim.site.ground?.() ?? []) {
      const still = new Batch()
      drawSolid(still, p)
      const group = still.build()
      group.position.copy(p.pos as T.Vector3)
      scene.add(group)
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
      if (!(o instanceof T.InstancedMesh || o instanceof T.BatchedMesh)) return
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
