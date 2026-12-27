import * as T from 'three'
import type { Simulation } from '../physics/simulation.ts'
import { attached, type Part, type Solid, type Tie } from '../physics/structure.ts'
import { type Batch, cone, nullPose, paint, solid as matt, tube } from './batch.ts'

const cladding = new T.MeshStandardMaterial({ roughness: 0.42, metalness: 0.35, side: T.DoubleSide })
const concrete = new T.MeshStandardMaterial({ roughness: 0.68, side: T.DoubleSide })
const pane = new T.MeshStandardMaterial({
  roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide,
})

const painted = new T.MeshStandardMaterial({ roughness: 0.72, side: T.DoubleSide, vertexColors: true })

/** One mesh for a part and its paving, so that each one costs a single draw call. */
function paved(body: Solid, color: number, skins: { color: number; solid: Solid }[]) {
  const vertices: number[] = [], indices: number[] = [], colors: number[] = []
  const tint = new T.Color()
  for (const layer of [{ color, solid: body }, ...skins]) {
    const start = vertices.length / 3
    for (const v of layer.solid.vertices) vertices.push(v)
    for (const i of layer.solid.indices) indices.push(start + i)
    tint.setHex(layer.color)
    for (let i = start; i < vertices.length / 3; i++) colors.push(tint.r, tint.g, tint.b)
  }
  const geo = geometry({ vertices, indices })
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return geo
}

function geometry({ vertices, indices }: Solid) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Average normals across faces of the same smooth sheet, but keep hard edges.
  const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal')
  const shared = new Map<string, number[]>()
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join()
    shared.set(key, [...(shared.get(key) ?? []), i])
  }
  const flat = Array.from({ length: pos.count }, (_, i) => new T.Vector3().fromBufferAttribute(normal, i))
  const sum = new T.Vector3()
  for (const group of shared.values())
    for (const i of group) {
      sum.set(0, 0, 0)
      for (const j of group) if (flat[i].dot(flat[j]) > 0.8) sum.add(flat[j])
      sum.normalize()
      normal.setXYZ(i, sum.x, sum.y, sum.z)
    }
  return geo
}

// Repeated modules have identical local solids apart from floating-point noise.
// Scope the cache to a building's batch so it does not retain discarded scenes.
const meshes = new WeakMap<Batch, Map<string, T.BufferGeometry>>()
const solidKey = (s: Solid) => s.vertices.map((v) => Math.round(v * 1e4)).join(',') + '/' + s.indices.join(',')

/** Draw the collision mesh; share repeated modules through the existing instancing. */
export function drawSolid(b: Batch, p: Part) {
  const look = p.look!
  let cache = meshes.get(b)
  if (!cache) { cache = new Map(); meshes.set(b, cache) }
  const key = solidKey(p.solid!) + (look.skins ? ':' + look.color + ':' + look.skins.map((s) => s.color + ':' + solidKey(s.solid)).join(';') : '')
  let geo = cache.get(key)
  if (!geo) {
    geo = look.skins ? paved(p.solid!, look.color, look.skins) : geometry(p.solid!)
    cache.set(key, geo)
  }
  if (look.skins) b.shape(geo, 0xffffff, [0, 0, 0], [1, 1, 1], painted)
  else b.shape(geo, look.color, [0, 0, 0], [1, 1, 1],
    look.glass ? pane : p.material === 'steel' ? cladding : concrete)
  for (const { a, b: end, r } of look.lines ?? []) b.beam(look.lineColor ?? 0xf2f2ec, a, end, r, paint)
  if (look.road) {
    const { x0, x1, y, z0, z1 } = look.road
    b.box(0x53585b, (x0 + x1) / 2 - p.pos.x, y - p.pos.y, (z0 + z1) / 2 - p.pos.z,
      x1 - x0, 0.06, Math.abs(z1 - z0), matt)
    for (const lane of [1, 2])
      b.box(0xe9e9e4, (x0 + x1) / 2 - p.pos.x, y + 0.035 - p.pos.y,
        z0 + ((z1 - z0) * lane) / 3 - p.pos.z, (x1 - x0) * 0.45, 0.02, 0.18, matt)
  }
}

const up = new T.Vector3(0, 1, 0)
export class Ties {
  private mesh: T.InstancedMesh
  private sockets: T.InstancedMesh
  private pose: T.Matrix4[]
  private foot: T.Matrix4[]
  private ties: Tie[]
  private shown: boolean[] = []
  constructor(scene: T.Object3D, ties: Tie[]) {
    this.ties = ties
    this.mesh = new T.InstancedMesh(tube, paint, ties.length)
    this.sockets = new T.InstancedMesh(cone, paint, ties.length)
    const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion()
    this.pose = ties.map((t) => {
      a.set(...t.from); b.set(...t.to)
      const d = b.clone().sub(a), l = d.length()
      q.setFromUnitVectors(up, d.normalize())
      return new T.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new T.Vector3(t.r, l, t.r))
    })
    this.foot = ties.map((t) => {
      if (!t.socket) return nullPose
      a.set(...t.from)
      const d = new T.Vector3(...t.to).sub(a).normalize()
      q.setFromUnitVectors(up, d)
      return new T.Matrix4().compose(a.addScaledVector(d, 1.5), q, new T.Vector3(0.62, 4, 0.62))
    })
    for (const m of [this.mesh, this.sockets]) {
      m.castShadow = true
      m.frustumCulled = false
      scene.add(m)
    }
  }
  sync(sim: Simulation) {
    const parts = sim.structure.parts
    let dirty = false
    this.ties.forEach((t, i) => {
      const on = attached(parts[t.a]) && attached(parts[t.b])
      if (this.shown[i] === on) return
      this.shown[i] = on
      dirty = true
      this.mesh.setMatrixAt(i, on ? this.pose[i] : nullPose)
      this.sockets.setMatrixAt(i, on ? this.foot[i] : nullPose)
    })
    if (dirty) this.mesh.instanceMatrix.needsUpdate = this.sockets.instanceMatrix.needsUpdate = true
  }
}
