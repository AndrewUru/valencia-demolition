import * as T from 'three'
import type { Tree } from '../geo/garden.ts'
import { grain, shade } from './grain.ts'
import { reveal } from './reveal.ts'

type P = [number, number, number]
/** Small closed shapes in one mesh, with a colour and a normal per corner. */
class Sculpt {
  private position: number[] = []
  private normal: number[] = []
  private color: number[] = []
  private tint = new T.Color()
  private corner(p: P, n: P, color: number, light: number) {
    const l = Math.hypot(...n) || 1
    this.position.push(...p)
    this.normal.push(n[0] / l, n[1] / l, n[2] / l)
    this.tint.setHex(color).multiplyScalar(light)
    this.color.push(this.tint.r, this.tint.g, this.tint.b)
  }
  trunk(color: number, y0: number, y1: number, r0: number, r1: number, sides: number, lean = 0) {
    const at = (k: number, top: number): P => {
      const a = (k / sides) * 2 * Math.PI, r = top ? r1 : r0
      return [Math.cos(a) * r + top * lean, top ? y1 : y0, Math.sin(a) * r]
    }
    for (let k = 0; k < sides; k++)
      for (const [i, top] of [[k, 0], [k, 1], [k + 1, 1], [k, 0], [k + 1, 1], [k + 1, 0]])
        this.corner(at(i, top), [Math.cos((i / sides) * 2 * Math.PI), 0, Math.sin((i / sides) * 2 * Math.PI)], color, 1)
  }
  /** Uneven clump of leaves. Shading darkens towards the bottom and inside of the crown. */
  clump(color: number, centre: P, size: P, rounds: number, seed: number, crown: P) {
    const ball = new T.IcosahedronGeometry(1, rounds).getAttribute('position')
    for (let i = 0; i < ball.count; i++) {
      const [x, y, z] = [ball.getX(i), ball.getY(i), ball.getZ(i)]
      const bump = 1 + 0.13 * Math.sin(x * 5.1 + seed) * Math.cos(z * 4.7 + seed * 1.7) + 0.1 * Math.sin(y * 6.3 + seed * 2.3)
      const p: P = [centre[0] + x * size[0] * bump, centre[1] + y * size[1] * bump, centre[2] + z * size[2] * bump]
      const out: P = [p[0] - crown[0] + x * 0.8, p[1] - crown[1] + y * 0.8, p[2] - crown[2] + z * 0.8]
      this.corner(p, out, color, 0.66 + 0.42 * T.MathUtils.clamp((p[1] - crown[1]) / size[1] * 0.5 + 0.5, 0, 1) + 0.08 * Math.sin(i * 2.1 + seed))
    }
  }
  /** Arching palm leaf, a strip folded along its midrib. */
  frond(color: number, y: number, turn: number, rise: number, steps: number, width: number) {
    const c = Math.cos(turn), s = Math.sin(turn)
    const at = (t: number, k: number): P => {
      const r = Math.sin(t * 1.45), w = width * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) * k
      return [c * r - s * w, y + rise * t - (rise + 0.62) * t ** 2.4 - Math.abs(k) * 0.07, s * r + c * w]
    }
    for (let i = 0; i < steps; i++)
      for (const k of [-1, 1]) {
        const a = at(i / steps, 0), b = at((i + 1) / steps, 0), d = at((i + 1) / steps, k), e = at(i / steps, k)
        for (const p of k > 0 ? [a, d, b, a, e, d] : [a, b, d, a, d, e])
          this.corner(p, [c * 0.4 - s * k * 0.35, 1, s * 0.4 + c * k * 0.35], color, 0.72 + 0.4 * (i / steps))
      }
  }
  build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    return geo
  }
}

const bark = 0x7a664f
/** Shapes for a crown of radius 1, near and far, in the order of TREES. */
const shapes: [() => T.BufferGeometry, () => T.BufferGeometry][] = [
  [() => {
    const s = new Sculpt(), mid: P = [0, 1.65, 0]
    s.trunk(bark, 0, 1.3, 0.1, 0.07, 6)
    s.clump(0x66863f, [0.02, 1.78, 0], [0.74, 0.78, 0.74], 1, 1, mid)
    s.clump(0x5c7c3b, [0.42, 1.45, 0.24], [0.56, 0.5, 0.56], 1, 4, mid)
    s.clump(0x5f8040, [-0.4, 1.5, 0.22], [0.56, 0.52, 0.56], 1, 7, mid)
    s.clump(0x587638, [0.02, 1.42, -0.46], [0.54, 0.48, 0.52], 1, 9, mid)
    return s.build()
  }, () => {
    const s = new Sculpt()
    s.trunk(bark, 0, 1.1, 0.1, 0.08, 3)
    s.clump(0x5f7e3c, [0, 1.62, 0], [0.98, 0.92, 0.98], 1, 1, [0, 1.62, 0])
    return s.build()
  }],
  [() => {
    const s = new Sculpt()
    s.trunk(0x8b7a62, 0, 3.7, 0.11, 0.085, 6)
    s.trunk(0x9a7d52, 3.35, 3.85, 0.09, 0.17, 6)
    for (let i = 0; i < 9; i++) s.frond(0x6b8a45, 3.8, (i / 9) * 2 * Math.PI, 0.75, 4, 0.13)
    for (let i = 0; i < 9; i++) s.frond(0x5b7a3c, 3.74, ((i + 0.5) / 9) * 2 * Math.PI, 0.22, 4, 0.13)
    return s.build()
  }, () => {
    const s = new Sculpt()
    s.trunk(0x8b7a62, 0, 3.8, 0.11, 0.1, 3)
    for (let i = 0; i < 8; i++) s.frond(0x63823f, 3.8, (i / 8) * 2 * Math.PI, 0.5, 2, 0.2)
    return s.build()
  }],
  [() => {
    const s = new Sculpt(), mid: P = [0.1, 1.9, 0]
    s.trunk(0x7d5f4a, 0, 1.9, 0.09, 0.06, 6, 0.1)
    s.clump(0x4d6c3a, [0.1, 2.1, 0], [0.8, 0.42, 0.8], 1, 2, mid)
    s.clump(0x456235, [0.55, 1.88, 0.2], [0.5, 0.3, 0.48], 1, 5, mid)
    s.clump(0x486637, [-0.4, 1.8, -0.25], [0.55, 0.3, 0.52], 1, 8, mid)
    return s.build()
  }, () => {
    const s = new Sculpt()
    s.trunk(0x7d5f4a, 0, 1.8, 0.09, 0.07, 3, 0.1)
    s.clump(0x486637, [0.1, 1.98, 0], [0.98, 0.5, 0.98], 1, 2, [0.1, 1.98, 0])
    return s.build()
  }],
  [() => {
    const s = new Sculpt()
    s.trunk(bark, 0, 0.8, 0.12, 0.12, 5)
    s.clump(0x3f5d38, [0, 2.9, 0], [0.62, 2.5, 0.62], 1, 3, [0, 2.9, 0])
    return s.build()
  }, () => {
    const s = new Sculpt()
    s.clump(0x3f5d38, [0, 2.9, 0], [0.62, 2.7, 0.62], 1, 3, [0, 2.9, 0])
    return s.build()
  }],
]
const foliage = new T.MeshLambertMaterial({ vertexColors: true })
/** Palm leaves are flat and must be seen from below as well. */
const fronds = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
foliage.onBeforeCompile = fronds.onBeforeCompile = (shader) => {
  shader.uniforms.grain = grain
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLeaf = position * vec3(instanceMatrix[1][1]); vFar = -mvPosition.z;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vLeaf; varying float vFar;
      uniform sampler2D grain;`)
    // Crowns between the camera and the machine dissolve instead of hiding it.
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (vFar < 15. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(7., 15., vFar)) discard;
      float close = smoothstep(150., 40., vFar);
      if (close > 0.) {
        float leaf = texture2D(grain, vLeaf.xy * .11 + vLeaf.zz * vec2(.083, -.071)).g;
        diffuseColor.rgb *= mix(1., .62 + leaf * .78, close);
      }`)
}
reveal(foliage)
reveal(fronds)
const CELL = 130, NEAR = 190
const UP = new T.Vector3(0, 1, 0)

type Planted = { x: number; z: number; r: number; near: T.InstancedMesh; far: T.InstancedMesh; index: number; upright: T.Matrix4; down: boolean }
type Falling = { tree: Planted; number: number; age: number; axis: T.Vector3 }

/** Trees grouped by square cells, so that hidden ones are skipped and distant ones use simpler shapes. */
export class Trees {
  readonly group = new T.Group()
  private all: Planted[] = []
  private falling: Falling[] = []
  private blobs: T.InstancedMesh
  constructor(trees: readonly Tree[]) {
    const cells = new Map<string, { kind: number; cx: number; cz: number; list: number[] }>()
    trees.forEach(([x, z, , kind], i) => {
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), key = [cx, cz, kind].join()
      const cell = cells.get(key) ?? { kind, cx: (cx + 0.5) * CELL, cz: (cz + 0.5) * CELL, list: [] }
      cell.list.push(i)
      cells.set(key, cell)
    })
    const geometry = shapes.map(([near, far]) => [near(), far()])
    const pose = new T.Matrix4(), q = new T.Quaternion(), tint = new T.Color()
    for (const { kind, cx, cz, list } of cells.values()) {
      const [near, far] = geometry[kind].map((geo) => new T.InstancedMesh(geo, kind === 1 ? fronds : foliage, list.length))
      near.castShadow = near.receiveShadow = true
      list.forEach((id, index) => {
        const [x, z, r] = trees[id], a = Math.abs(Math.sin(id * 12.9898) * 43758.5453) % 1, b = (a * 7.31) % 1
        q.setFromAxisAngle(UP, a * 6.28)
        const upright = new T.Matrix4().compose(new T.Vector3(x - cx, 0, z - cz), q, new T.Vector3(r, r * (0.88 + b * 0.26) * (r < 2 && !kind ? 1.35 : 1), r))
        tint.setRGB(0.86 + b * 0.32, 0.82 + a * 0.2, 0.9 + b * 0.3)
        for (const mesh of [near, far]) {
          mesh.setMatrixAt(index, upright)
          mesh.setColorAt(index, tint)
        }
        this.all[id] = { x, z, r, near, far, index, upright, down: false }
      })
      const lod = new T.LOD()
      lod.position.set(cx, 0, cz)
      lod.addLevel(near, 0).addLevel(far, NEAR, 0.08)
      this.group.add(lod)
    }
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, trees.length)
    trees.forEach(([x, z, r], i) => this.blobs.setMatrixAt(i, pose.makeScale(r * 2.3, 1, r * 2.3).setPosition(x, 0.05, z)))
    this.group.add(this.blobs)
  }
  /** Knock down what stands within reach of a machine, away from it. */
  fell(x: number, z: number, reach: number, at = 0) {
    this.all.forEach((tree, number) => {
      const dx = tree.x - x, dz = tree.z - z, l = Math.hypot(dx, dz)
      if (tree.down || l > reach + Math.min(1, tree.r * 0.3)) return
      tree.down = true
      this.falling.push({ tree, number, age: at, axis: new T.Vector3(l ? dz / l : 0, 0, l ? -dx / l : 1) })
      this.blobs.setMatrixAt(number, new T.Matrix4().makeScale(0, 0, 0))
      this.blobs.instanceMatrix.needsUpdate = true
    })
  }
  /** Returns whether anything moved, so that shadows can follow. */
  update(dt: number) {
    if (!this.falling.length) return false
    const pose = new T.Matrix4(), spin = new T.Matrix4()
    for (const fall of this.falling) {
      fall.age += dt
      const { near, far, index, upright } = fall.tree, t = Math.min(1, fall.age / 1.5)
      spin.makeRotationAxis(fall.axis, t ** 2.6 * 1.47)
      const p = new T.Vector3().setFromMatrixPosition(upright)
      pose.copy(upright).setPosition(0, 0, 0).premultiply(spin).setPosition(p)
      for (const mesh of [near, far]) {
        mesh.setMatrixAt(index, pose)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
    this.falling = this.falling.filter((f) => f.age < 1.5)
    return true
  }
  get felled() { return this.all.filter((t) => t.down).length }
  replant() {
    this.falling = []
    this.all.forEach((tree, i) => {
      if (!tree.down) return
      tree.down = false
      for (const mesh of [tree.near, tree.far]) {
        mesh.setMatrixAt(tree.index, tree.upright)
        mesh.instanceMatrix.needsUpdate = true
      }
      this.blobs.setMatrixAt(i, new T.Matrix4().makeScale(tree.r * 2.3, 1, tree.r * 2.3).setPosition(tree.x, 0.05, tree.z))
      this.blobs.instanceMatrix.needsUpdate = true
    })
  }
}
