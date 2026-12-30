import * as T from 'three'
import type { Tree } from '../geo/garden.ts'
import { grain, shade } from './grain.ts'
import { Splinters } from './splinters.ts'
import { breeze, LEAF, leafDepth, sprigs, sprinkle } from './leaves.ts'
import { reveal } from './reveal.ts'

type P = [number, number, number]
/** Small closed shapes in one mesh, with a colour and a normal per corner. */
class Sculpt {
  private position: number[] = []
  private normal: number[] = []
  private color: number[] = []
  private leaf: number[] = []
  private tint = new T.Color()
  private corner(p: P, n: P, color: number, light: number) {
    const l = Math.hypot(...n) || 1
    this.position.push(...p)
    this.normal.push(n[0] / l, n[1] / l, n[2] / l)
    this.tint.setHex(color).multiplyScalar(light)
    this.color.push(this.tint.r, this.tint.g, this.tint.b)
    this.leaf.push(0, 0, 0)
  }
  /** Sprigs of leaves over a crown, within its outline. */
  sprigs(color: number, count: number, centre: P, size: P, seed: number, scale: number) {
    sprinkle(count, centre, size, seed, scale, (p, n, light, leaf) => { this.corner(p, n, color, light * 1.1); this.leaf.splice(-3, 3, ...leaf) })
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
  /** Tapered bough with a triangular cross section, batched into the crown. */
  branch(start: P, end: P, radius: number) {
    const axis = new T.Vector3(...end).sub(new T.Vector3(...start)).normalize()
    const u = axis.clone().cross(UP).normalize(), v = axis.clone().cross(u)
    const normal = (i: number) => u.clone().multiplyScalar(Math.cos(i * 2 * Math.PI / 3))
      .addScaledVector(v, Math.sin(i * 2 * Math.PI / 3))
    for (let k = 0; k < 3; k++) {
      for (const [i, tip] of [[k, 0], [k+1, 0], [k, 1], [k, 1], [k+1, 0], [k+1, 1]]) {
        const n = normal(i)
        const point = new T.Vector3(...(tip ? end : start)).addScaledVector(n, radius * (tip ? 0.32 : 1))
        this.corner(point.toArray(), n.toArray(), bark, 0.86)
      }
    }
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
    geo.setAttribute('leaf', new T.Float32BufferAttribute(this.leaf, 3))
    return geo
  }
}

const bark = 0x7a664f
/** Shapes for a crown of radius 1, near and far, in the order of TREES. */
const shapes: [() => T.BufferGeometry, () => T.BufferGeometry][] = [
  [() => {
    const s = new Sculpt(), mid: P = [0, 1.65, 0]
    s.trunk(bark, 0, 1.3, 0.1, 0.07, 6)
    for (const tip of [[0.56, 1.43, 0.24], [-0.49, 1.41, 0.24], [0, 1.36, -0.57]] as P[])
      s.branch([0, 0.65, 0], tip, 0.071)
    s.clump(0x66863f, [0.02, 1.78, 0], [0.74, 0.78, 0.74], 1, 1, mid)
    s.clump(0x5c7c3b, [0.42, 1.45, 0.24], [0.56, 0.5, 0.56], 1, 4, mid)
    s.clump(0x5f8040, [-0.4, 1.5, 0.22], [0.56, 0.52, 0.56], 1, 7, mid)
    s.clump(0x587638, [0.02, 1.42, -0.46], [0.54, 0.48, 0.52], 1, 9, mid)
    s.sprigs(0x6d8d45, 52, [0, 1.62, 0], [1.0, 0.92, 1.0], 5, 0.27)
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
    for (let i = 0; i < 9; i++) s.frond(0x6b8a45, 3.8, (i / 9) * 2 * Math.PI, 0.95 + 0.48 * Math.sin(i * 4), 5, 0.13)
    for (let i = 0; i < 9; i++) s.frond(0x5b7a3c, 3.74, ((i + 0.5) / 9) * 2 * Math.PI, 0.25 + 0.24 * Math.cos(i * 5), 4, 0.13)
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
    s.branch([0.06, 1.15, 0], [0.66, 1.83, 0.19], 0.074)
    s.branch([0.06, 1.27, 0], [-0.53, 1.82, -0.27], 0.067)
    s.clump(0x4d6c3a, [0.1, 2.1, 0], [0.8, 0.42, 0.8], 1, 2, mid)
    s.clump(0x456235, [0.55, 1.88, 0.2], [0.5, 0.3, 0.48], 1, 5, mid)
    s.clump(0x486637, [-0.4, 1.8, -0.25], [0.55, 0.3, 0.52], 1, 8, mid)
    s.sprigs(0x4f6f3b, 44, [0.1, 2.0, 0], [0.98, 0.5, 0.94], 9, 0.23)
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
    const mid: P = [0, 2.65, 0]
    s.clump(0x34563b, [0, 1.72, 0], [0.58, 1.31, 0.58], 1, 3, mid)
    s.clump(0x44633a, [0, 3.14, 0], [0.52, 1.42, 0.52], 1, 6, mid)
    s.clump(0x527141, [0, 4.26, 0], [0.32, 1.12, 0.32], 0, 9, mid)
    return s.build()
  }, () => {
    const s = new Sculpt()
    s.trunk(bark, 0, 0.9, 0.12, 0.1, 3)
    s.clump(0x3f5d38, [0, 2.9, 0], [0.62, 2.7, 0.62], 1, 3, [0, 2.9, 0])
    return s.build()
  }],
]
const foliage = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
/** Palm leaves are flat and must be seen from below as well. */
const fronds = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
foliage.onBeforeCompile = fronds.onBeforeCompile = (shader) => {
  shader.uniforms.grain = grain; shader.uniforms.sprigs = sprigs; shader.uniforms.breeze = breeze
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', LEAF.vertexCommon + '\nvarying vec3 vLeaf; varying float vFar;').replace('#include <begin_vertex>', LEAF.vertexMove)
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLeaf = position * length(instanceMatrix[1].xyz); vFar = -mvPosition.z;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vSprig.z > .5) normal = normalize(vNormal);')
    .replace('#include <common>', LEAF.fragmentCommon + `
      varying vec3 vLeaf; varying float vFar;
      uniform sampler2D grain;`)
    // Crowns between the camera and the machine dissolve instead of hiding it.
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (vFar < 15. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(7., 15., vFar)) discard;
      ${LEAF.cut}
      float close = (1. - smoothstep(40., 150., vFar)) * step(vSprig.z, .5);
      if (close > 0.) {
        bool wood = diffuseColor.r > diffuseColor.g;
        vec2 uvDetail = wood ? vec2((vLeaf.x + vLeaf.z) * .32, vLeaf.y * .035)
                             : vLeaf.xy * .11 + vLeaf.zz * vec2(.083, -.071);
        float leaf = texture2D(grain, uvDetail).g;
        diffuseColor.rgb *= mix(1., .62 + leaf * .78, close);
      }`)
}
reveal(foliage)
reveal(fronds)
const CELL = 130, NEAR = 190
const UP = new T.Vector3(0, 1, 0)

type Planted = { x: number; z: number; r: number; near: T.InstancedMesh; far: T.InstancedMesh; index: number; upright: T.Matrix4; down: boolean }
type Falling = { tree: Planted; age: number; axis: T.Vector3; angle: number; duration: number }

const GRID = 16
const CUT = 0.16

/** Exact limiting vertex across both LODs. Lift the cut end by CUT * radius * sin(angle). */
function contactAngle(tree: Planted, dx: number, dz: number) {
  const local = new T.Vector3(), m = tree.upright.elements
  let slope = 0
  for (const mesh of [tree.near, tree.far]) {
    const vertices = mesh.geometry.getAttribute('position'), leaf = mesh.geometry.getAttribute('leaf')
    for (let i = 0; i < vertices.count; i++) {
      // Leaves give way; the trunk rests on what is firm.
      if (leaf.getZ(i) > 0.5) continue
      local.fromBufferAttribute(vertices, i)
      if (local.y <= 0) continue
      const run = (m[0] * dx + m[2] * dz) * local.x + (m[8] * dx + m[10] * dz) * local.z
      slope = Math.max(slope, (run - CUT * tree.r) / (local.y * m[5]))
    }
  }
  return Math.atan2(1, slope)
}

/** Trees grouped by square cells, so that hidden ones are skipped and distant ones use simpler shapes. */
export class Trees {
  readonly group = new T.Group()
  private all: Planted[] = []
  private falling: Falling[] = []
  private grid = new Map<string, number[]>()
  private chips = new Splinters()
  private stumps: T.InstancedMesh
  private pose = new T.Matrix4()
  private spin = new T.Matrix4()
  private blobs: T.InstancedMesh
  constructor(trees: readonly Tree[]) {
    const cells = new Map<string, { kind: number; cx: number; cz: number; list: number[] }>()
    trees.forEach(([x, z, , kind], i) => {
      const bucket = Math.floor(x / GRID) + ',' + Math.floor(z / GRID)
      const ids = this.grid.get(bucket) ?? []
      ids.push(i)
      this.grid.set(bucket, ids)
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
      near.customDepthMaterial = leafDepth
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
      // Include the full sweep of each crown, even after its instance rotates.
      for (const mesh of [near, far]) {
        mesh.computeBoundingSphere()
        const bounds = mesh.geometry.boundingSphere!
        const extent = bounds.center.length() + bounds.radius
        for (const id of list) {
          const matrix = this.all[id].upright
          const radius = extent * matrix.getMaxScaleOnAxis() + CUT * trees[id][2]
          mesh.boundingSphere!.union(new T.Sphere(new T.Vector3().setFromMatrixPosition(matrix), radius))
        }
      }
      const lod = new T.LOD()
      lod.position.set(cx, 0, cz)
      lod.addLevel(near, 0).addLevel(far, NEAR, 0.08)
      this.group.add(lod)
    }
    this.blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, trees.length)
    trees.forEach(([x, z, r], i) => this.blobs.setMatrixAt(i, pose.makeScale(r * 2.3, 1, r * 2.3).setPosition(x, 0.05, z)))
    const stump = new T.CylinderGeometry(0.1, 0.14, CUT, 7).translate(0, CUT / 2, 0)
    this.stumps = new T.InstancedMesh(stump, new T.MeshLambertMaterial({ color: 0x996c42 }), trees.length)
    this.stumps.count = 0
    this.group.add(this.blobs, this.stumps, this.chips.mesh)
  }
  /** Knock down what stands within reach of a machine, away from it. */
  fell(x: number, z: number, reach: number, at = 0) {
    const range = reach + 1
    for (let ix = Math.floor((x - range) / GRID); ix <= Math.floor((x + range) / GRID); ix++) {
      for (let iz = Math.floor((z - range) / GRID); iz <= Math.floor((z + range) / GRID); iz++) {
        const ids = this.grid.get(ix + ',' + iz)
        if (!ids) continue
        for (const id of ids) {
          const tree = this.all[id]
          if (tree.down) continue
          const dx = tree.x - x, dz = tree.z - z, distance = Math.hypot(dx, dz)
          if (distance > reach + Math.min(1, tree.r * 0.3)) continue
          tree.down = true
          const axis = new T.Vector3(distance ? dz / distance : 0, 0, distance ? -dx / distance : 1)
          const angle = contactAngle(tree, -axis.z, axis.x)
          const duration = Math.min(1.7, 0.8 + 0.28 * Math.sqrt(tree.r))
          this.falling.push({ tree, age: at, axis, angle, duration })
          this.blobs.setMatrixAt(id, this.pose.makeScale(0, 0, 0))
          this.blobs.instanceMatrix.needsUpdate = true
          const r = tree.r
          this.stumps.setMatrixAt(this.stumps.count++, this.pose.makeScale(r, r, r).setPosition(tree.x, 0, tree.z))
          this.stumps.instanceMatrix.needsUpdate = true
          this.stumps.boundingSphere = null
          if (!at) this.chips.burst(tree.x, CUT * r, tree.z, id)
        }
      }
    }
  }
  /** Only moving trees require a shadow pass. */
  update(dt: number) {
    this.chips.update(dt)
    if (!this.falling.length) return false
    const { pose, spin } = this
    let active = 0
    for (const fall of this.falling) {
      fall.age += dt
      const { near, far, index, upright, r } = fall.tree
      const t = Math.min(1, fall.age / fall.duration)
      const rebound = (t - 0.8) / 0.2
      const angle = t < 0.8 ? fall.angle * (t / 0.8) ** 2.3
        : fall.angle - 0.12 * Math.sin(Math.PI * rebound) * (1 - rebound)
      spin.makeRotationAxis(fall.axis, angle)
      pose.copy(upright).setPosition(0, 0, 0).premultiply(spin)
        .setPosition(upright.elements[12], CUT * r * Math.sin(angle), upright.elements[14])
      for (const mesh of [near, far]) {
        mesh.setMatrixAt(index, pose)
        mesh.instanceMatrix.needsUpdate = true
      }
      if (t < 1) this.falling[active++] = fall
    }
    this.falling.length = active
    return true
  }
  get felled() { return this.stumps.count }
  replant() {
    this.stumps.count = 0
    this.chips.reset()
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
