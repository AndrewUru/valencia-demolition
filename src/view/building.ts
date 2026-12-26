import * as T from 'three'
import { GAME, random } from '../config.ts'
import type { Simulation } from '../physics/simulation.ts'
import { materials } from '../physics/materials.ts'
import { Batch, cube, glass, nullPose, sphere, tube } from './batch.ts'
import { bricks } from './surfaces.ts'

const frame = 0xefe3c9,
  iron = 0x394147
const pos = new T.Vector3(),
  q = new T.Quaternion(),
  scale = new T.Vector3(1, 1, 1)

// Continuous, scaled-down architectural study. Actual construction geometry is
// not known precisely enough here to treat this mesh as a surveyed replica.
const hemisGlass = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide })
function hemisPoint(x: number, angle: number): [number, number, number] {
  const u = Math.max(-1, Math.min(1, (x + 6.4) / 6.4))
  const envelope = Math.sqrt(Math.max(0, 1 - u * u))
  return [x, 2.44 + 3.1 * envelope * Math.sin(angle), 3.52 * envelope * Math.cos(angle)]
}
function hemisShell(center: number, y: number) {
  const vertices: number[] = [], indices: number[] = []
  const nx = 10, na = 20
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= na; j++) {
    const [x, h, z] = hemisPoint(center - 1.6 + i * 3.2 / nx, j * Math.PI / na)
    vertices.push(x - center, h - y, z)
    if (i < nx && j < na) {
      const a = i * (na + 1) + j, b = a + na + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export class Building {
  batch = new Batch()
  chips = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), GAME.maxChips)
  poses: T.Matrix4[] = []
  cracked: boolean[] = []
  constructor(scene: T.Scene, sim: Simulation, style: 'building' | 'hemisferic' | 'bridge' = 'building') {
    const b = this.batch,
      randomize = random(9)
    for (const p of sim.structure.parts) {
      this.poses.push(new T.Matrix4())
      b.owner = p.id
      const { x, y, z } = p.size
      const side = Math.abs(p.face) === 2
      b.origin(0, 0, 0, side ? (Math.sign(p.face) * Math.PI) / 2 : p.face < 0 ? Math.PI : 0)
      if (style === 'bridge') {
        if (p.kind === 'roof') {
          b.beam(0xf1f1ec, [0, -y / 2, 0], [1.4, y / 2, 0], 0.48)
          for (let i = 0; i < 6; i++) {
            const t = (i + 1) / 7
            const top: [number, number, number] = [1.4 * t, -y / 2 + y * t, 0]
            for (const side of [-1, 1])
              b.beam(0xcfd4d2, top, [-4.6 + i * 1.8, -y / 2, side * 2.35], 0.04)
          }
        } else {
          b.box(p.kind === 'floor' ? 0xbec5c2 : 0xe7e9e3, 0, 0, 0, x, y, z)
          if (p.kind === 'floor') {
            b.box(0x606a6c, 0, y / 2 + 0.025, 0, x, 0.05, z - 0.7)
            for (const side of [-1, 1]) {
              b.box(0xf4f3e9, 0, y / 2 + 0.45, side * (z / 2 - 0.12), x, 0.08, 0.08)
              for (const dx of [-x * 0.4, 0, x * 0.4])
                b.box(0xf4f3e9, dx, y / 2 + 0.24, side * (z / 2 - 0.12), 0.07, 0.48, 0.07)
            }
          }
        }
        continue
      }
      if (style === 'hemisferic') {
        if (p.kind === 'roof') {
          b.shape(hemisShell(p.pos.x, p.pos.y), 0x88afbd, [0, 0, 0], [1, 1, 1], hemisGlass)
          for (let n = 0; n < 6; n++) {
            const gx = p.pos.x - 1.6 + (n + 0.5) * 3.2 / 6
            for (let k = 0; k < 16; k++) {
              const a = hemisPoint(gx, k * Math.PI / 16), c = hemisPoint(gx, (k + 1) * Math.PI / 16)
              b.beam(0xf1f1e9, [a[0] - p.pos.x, a[1] - p.pos.y, a[2]],
                [c[0] - p.pos.x, c[1] - p.pos.y, c[2]], 0.065)
            }
          }
          for (let n = 0; n < 10; n++) {
            const a = hemisPoint(p.pos.x - 1.6 + n * 3.2 / 10, Math.PI / 2)
            const c = hemisPoint(p.pos.x - 1.6 + (n + 1) * 3.2 / 10, Math.PI / 2)
            b.beam(0xf5f4ec, [a[0] - p.pos.x, a[1] - p.pos.y, a[2]],
              [c[0] - p.pos.x, c[1] - p.pos.y, c[2]], 0.28)
          }
          if (Math.abs(p.pos.x + 8) < 0.1)
            b.shape(sphere, 0xe9ebe5, [1.6, -0.75, 0], [1.92, 1.92, 1.92])
        } else b.box(p.kind === 'floor' ? 0xe7e6dd : 0xf3f2e9, 0, 0, 0, x, y, z)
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
    this.sync(sim, true)
  }

  sync(sim: Simulation, force = false) {
    let dirty = force
    for (const p of sim.structure.parts) {
      const b = sim.bodies[p.id],
        m = this.poses[p.id]
      if (this.cracked[p.id] !== (p.state === 'cracked')) dirty = true
      this.cracked[p.id] = p.state === 'cracked'
      if (!b) m.copy(nullPose)
      else if (b.isFixed()) m.makeTranslation(p.pos.x, p.pos.y, p.pos.z)
      else m.compose(pos.copy(b.translation()), q.copy(b.rotation()), scale)
    }
    this.batch.update(this.poses, dirty ? this.cracked : undefined)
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
