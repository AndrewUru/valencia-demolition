import * as T from 'three'
import type { XY } from '../geo/projection.ts'
import { ajuntamentFrame } from '../mission/ajuntament.ts'
import { toLocal } from '../mission/frame.ts'
import { BENCHES, FOUNTAIN, KIOSKS, LAMPS, TREES, VINATEA } from '../mission/plaza.ts'
import { toComplex } from '../mission/frame.ts'
import { box, extrude, join, regular, type P3 } from '../mission/solid.ts'
import type { Solid } from '../physics/structure.ts'
import { air } from './air.ts'
import { Relief } from './facades.ts'
import { triangles } from './garden.ts'
import { grain } from './grain.ts'
import { Trees } from './trees.ts'
import { time, waterSurface } from './water.ts'

export const coat = new T.MeshLambertMaterial({ vertexColors: true })
coat.onBeforeCompile = (s) => {
  s.uniforms.airLamps = air.airLamps
  // The panes of the lanterns are told by their two colours.
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float airLamps;')
    .replace('#include <opaque_fragment>', 'if (distance(vColor.rgb, vec3(.8148, .7379, .5395)) < .014 || distance(vColor.rgb, vec3(.8796, .7913, .5647)) < .014) outgoingLight += vec3(1., .66, .3) * 2.6 * airLamps;\n#include <opaque_fragment>')
}
/** Paving with joints: `slab` holds the size of the tiles in metres. */
const paving = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
paving.onBeforeCompile = (s) => {
  s.uniforms.grain = grain
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float slab; varying vec3 vPlan; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvPlan = vec3(position.xz, slab); vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlan; varying float vFar; uniform sampler2D grain;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= .88 + .24 * texture2D(grain, vPlan.xy * .021).r;
      if (vPlan.z > .1) {
        vec2 cell = vPlan.xy / vPlan.z; cell.x += .5 * mod(floor(cell.y), 2.);
        vec2 edge = abs(fract(cell - .5) - .5) * vPlan.z, w = fwidth(cell) * vPlan.z;
        float joint = max(1. - smoothstep(.01, .02 + w.x, edge.x), 1. - smoothstep(.01, .02 + w.y, edge.y)), near = 1. - smoothstep(25., 110., vFar);
        float tone = fract(sin(dot(floor(cell), vec2(12.9, 78.2))) * 43758.5);
        diffuseColor.rgb *= 1. + ((tone - .5) * .16 - joint * .2) * near;
      }`)
}
export const rect = (x0: number, x1: number, z0: number, z1: number): XY[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const disc = (x: number, z: number, r: number, n = 40) => regular(x, z, r, n) as XY[]
/** Colour, size of the tiles and outline, in painting order. */
const FLOORS: [number, number, XY[]][] = [
  [0xb7a89e, 0.6, [[9.8, -150], [27, -150], [27, -62], [62.5, -62], [67, -52], [41, -44.5], [27, -44], [27, 49], [9.8, 49]]],
  [0xc9a08c, 0.4, [[0, -45], [9.8, -43], [9.8, 47], [0, 47]]], [0xc9a08c, 0.4, rect(0, 9.8, -98, -62)], [0xc9a08c, 0.4, rect(0, 9.8, -150, -108)],
  [0xc9a08c, 0.4, [[27, -43], [31, -46], [66, -50], [73, -46], [97, 14], [99, 28], [96, 40], [89, 48.5], [83, 51.5], [38, 53], [29, 52], [27, 48]]],
  [0xcfcac0, 1.2, [[41.5, -38], [68, -34], [80.5, -0.5], [83, 24], [79, 30], [70, 34.6], [41.5, 34.6]]],
  [0xc9a08c, 0.4, [[25, -108], [36, -106], [61.5, -73], [62.4, -67], [59, -64], [27, -61.5], [25, -64]]],
]
/** Gravel round the fountain, laid over the mapped lawn. */
const RINGS: [number, number, XY[]][] = [[0xa97f70, 0, disc(FOUNTAIN.x, FOUNTAIN.z, 13.4)], [0xb8aa9c, 0.5, rect(27, 29.2, -82.4, -79.8)]]

export function floor(list: [number, number, XY[]][], y: number, order: number) {
  const position: number[] = [], color: number[] = [], size: number[] = [], tint = new T.Color()
  for (const [hex, tile, ring] of list) {
    tint.setHex(hex)
    for (const [x, z] of triangles(ring)) { position.push(x, y, z); color.push(tint.r, tint.g, tint.b); size.push(tile) }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => Number(i % 3 === 1)), 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('slab', new T.Float32BufferAttribute(size, 1))
  const mesh = new T.Mesh(g, paving)
  mesh.receiveShadow = true
  mesh.renderOrder = order
  return mesh
}

/** Ring of stone between two radii. */
const hoop = (r0: number, r1: number, y0: number, y1: number, n = 48): Solid => {
  const at = (r: number, i: number): [number, number] => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n)]
  return join(...Array.from({ length: n }, (_, i) => extrude([at(r0, i), at(r1, i), at(r1, i + 1), at(r0, i + 1)], y0, y1)))
}
type Jet = { from: P3; speed: P3; drops: number; size: number }
/** Drops fly along their parabola in the vertex shader; nothing is computed per frame. */
function jets(list: Jet[]) {
  const total = list.reduce((n, j) => n + j.drops, 0), drop = new T.OctahedronGeometry(1)
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', drop.getAttribute('position')); g.setAttribute('normal', drop.getAttribute('normal'))
  g.instanceCount = total
  const from = new Float32Array(total * 3), speed = new Float32Array(total * 3), life = new Float32Array(total * 3)
  let k = 0
  for (const { from: p, speed: v, drops, size } of list) {
    // Time of flight back to the level of the lower basin.
    const flight = (v[1] + Math.sqrt(v[1] * v[1] + 19.6 * Math.max(0, p[1] - 0.45))) / 9.8
    for (let i = 0; i < drops; i++, k++) {
      const r = (n: number) => { const s = Math.sin((k + 1) * n) * 43758.5; return s - Math.floor(s) }
      from.set(p, k * 3)
      speed.set([v[0] + (r(12.9) - 0.5) * 0.32, v[1] * (0.93 + r(78.2) * 0.1), v[2] + (r(37.7) - 0.5) * 0.32], k * 3)
      life.set([flight, (i + r(3.1)) / drops, size * (0.6 + r(9.3) * 0.7)], k * 3)
    }
  }
  g.setAttribute('from', new T.InstancedBufferAttribute(from, 3))
  g.setAttribute('speed', new T.InstancedBufferAttribute(speed, 3))
  g.setAttribute('life', new T.InstancedBufferAttribute(life, 3))
  const m = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6f8794, transparent: true, opacity: 0.62, depthWrite: false })
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 from; attribute vec3 speed; attribute vec3 life; uniform float time;')
      .replace('#include <begin_vertex>', `
        float age = fract(time / life.x + life.y) * life.x;
        vec3 way = speed - vec3(0., 9.8 * age, 0.), along = normalize(way + vec3(.001));
        vec3 local = position * life.z * (1. + age * .5);
        vec3 transformed = from + speed * age - vec3(0., 4.9 * age * age, 0.) + local + along * dot(position, along) * life.z * min(2.6, length(way) * .3);`)
  }
  const mesh = new T.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  mesh.name = 'jets'
  return mesh
}
function fountain() {
  const group = new T.Group(), r = new Relief(), rim = 0xb9b1a2, wet = 0x8f8a63, deep = 0x5a7f80
  r.add(rim, hoop(9.45, 10, 0, 0.62)); r.add(deep, extrude(regular(0, 0, 9.5, 48), 0.02, 0.1))
  r.add(rim, hoop(6.9, 7.5, 0.1, 1.05), hoop(7.2, 7.75, 0.92, 1.12)); r.add(wet, extrude(regular(0, 0, 7, 48), 0.1, 0.72))
  r.add(wet, hoop(5, 6.4, 0.7, 1.35)); r.add(rim, hoop(4.55, 5.1, 0.7, 1.7)); r.add(0x6f8a86, extrude(regular(0, 0, 4.7, 40), 0.7, 1.3))
  r.add(rim, hoop(1.7, 2.1, 1.3, 2.05, 24)); r.add(wet, extrude(regular(0, 0, 1.8, 24), 1.3, 1.85))
  for (const [x, z] of regular(0, 0, 3.4, 12)) { r.add(rim, extrude(regular(x, z, 0.5, 4, 0.8), 1.3, 1.72)); r.add(0x9fc4cc, extrude(regular(x, z, 0.36, 4, 0.8), 1.72, 1.76)) }
  const stone = new T.Mesh(r.geometry(), coat)
  stone.castShadow = stone.receiveShadow = true
  group.add(stone)
  const water = (r1: number, r0: number, y: number) => {
    const ring = regular(0, 0, r1, 40) as XY[], holes = r0 ? [(regular(0, 0, r0, 40) as XY[]).reverse()] : []
    const m = waterSurface([{ osm: 0, deep: false, ring, holes }])
    m.position.y = y - 0.16
    group.add(m)
  }
  water(9.46, 7.5, 0.46); water(6.95, 6.4, 0.98); water(4.6, 2.1, 1.56); water(1.72, 0, 1.98)
  const list: Jet[] = []
  for (const [x, z] of regular(0, 0, 9.3, 16)) list.push({ from: [x, 0.62, z], speed: [-x * 0.21, 4.9, -z * 0.21], drops: 34, size: 0.055 })
  for (const [x, z] of regular(0, 0, 3.4, 12)) list.push({ from: [x, 1.75, z], speed: [x * 0.02, 6.4, z * 0.02], drops: 42, size: 0.085 })
  for (const [x, z] of regular(0, 0, 0.8, 8)) list.push({ from: [x, 1.95, z], speed: [x * 0.5, 9.4, z * 0.5], drops: 70, size: 0.12 })
  list.push({ from: [0, 1.95, 0], speed: [0, 11.2, 0], drops: 130, size: 0.13 })
  // Sheet of water that spills from the raised basin.
  for (const [x, z] of regular(0, 0, 7.7, 48)) list.push({ from: [x, 1.12, z], speed: [x * 0.05, 0.1, z * 0.05], drops: 7, size: 0.07 })
  group.add(jets(list))
  group.position.set(FOUNTAIN.x, 0, FOUNTAIN.z)
  return group
}

/** Francesc de Vinatea, in bronze on a tall pedestal. */
function monument(r: Relief) {
  const { x, z, half } = VINATEA, sq = (k: number): XY[] => rect(x - k, x + k, z - k, z + k), bronze = 0x3b3d37
  r.add(0xb5a88e, extrude(sq(half * 1.7), 0, 0.35), extrude(sq(half * 1.4), 0.35, 0.8)); r.add(0xc4b597, extrude(sq(half), 0.8, 5.3)); r.add(0xb5a88e, extrude(sq(half * 1.12), 5.3, 5.7), extrude(sq(half * 1.3), 5.7, 6), extrude(sq(half * 0.8), 6, 6.25))
  r.add(0xa3947a, box(x + half, x + half + 0.05, 1.7, 4.4, z - 0.8, z + 0.8), box(x - half - 0.05, x - half, 1.7, 4.4, z - 0.8, z + 0.8))
  r.add(bronze, extrude(regular(x, z, 0.72, 10), 6.25, 8.3, regular(x, z, 0.5, 10)), extrude(regular(x, z, 0.5, 10), 8.3, 9.3, regular(x, z, 0.62, 10)), extrude(regular(x, z, 0.62, 10), 9.3, 9.6, regular(x, z, 0.2, 10)), extrude(regular(x, z, 0.27, 8), 9.55, 10.1, regular(x, z, 0.24, 8)), extrude(regular(x, z, 0.32, 8), 10, 10.3, regular(x, z, 0.12, 8)))
  r.add(bronze, box(x - 0.15, x + 0.15, 8.4, 8.65, z + 0.5, z + 1.25), box(x - 0.17, x + 0.17, 8.5, 9.35, z + 0.42, z + 0.68), box(x - 0.17, x + 0.17, 8, 9.35, z - 0.7, z - 0.45))
}
function hedges(r: Relief) {
  const n = 40
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, at = (k: number, q: number): XY => [FOUNTAIN.x + k * Math.cos(q), FOUNTAIN.z + k * Math.sin(q)]
    // The walk that leads to the fountain cuts the hedge.
    if (Math.abs(a - Math.PI) < 0.16) continue
    r.add(i % 2 ? 0x476b32 : 0x507537, extrude([at(13.4, a), at(14.1, a), at(14.1, b), at(13.4, b)], 0, 0.55))
    if (i > 4 && i < 15) for (const k of [14.6, 15.2]) r.add([0xb2392f, 0xc9543f, 0xd8a13a][i % 3], extrude(regular(...at(k, a), 0.24, 5), 0, 0.3, regular(...at(k, a), 0.12, 5)))
  }
}

function stall() {
  const r = new Relief(), brown = 0x53372f, roof = 0x9c5b48, stone = 0xcbb898, cut = (x: number, z: number, c: number): XY[] => [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]]
  r.add(0x8d8478, extrude(cut(3.05, 1.5, 0.7), 0, 0.15)); r.add(stone, extrude(cut(2.8, 1.25, 0.6), 0.15, 2.35)); r.add(brown, extrude(cut(2.86, 1.31, 0.6), 2.35, 3.05))
  r.add(0xb99a4e, ...[2.5, 2.65, 2.8].map((y) => extrude(cut(2.89, 1.34, 0.6), y, y + 0.05)))
  r.add(roof, extrude(cut(3.1, 1.55, 0.7), 3.05, 3.35, cut(3.65, 2.1, 0.8)), extrude(cut(3.65, 2.1, 0.8), 3.35, 3.5), extrude(cut(3.5, 1.95, 0.8), 3.5, 3.8, cut(1.6, 0.5, 0.2)))
  for (const x of [-2.2, -0.75, 0.75, 2.2]) for (const z of [-1.28, 1.28]) r.add(brown, box(x - 0.06, x + 0.06, 0.15, 2.35, z - 0.04, z + 0.04))
  r.add(0x3a3532, box(-2, 2, 0.95, 2.2, 1.24, 1.29))
  // Buckets of flowers in front of the counter.
  const colors = [0xd34a5e, 0xf0c23c, 0xe8e4ee, 0xd9782e, 0xa04b9c, 0xe58aa6]
  for (let i = 0; i < 14; i++) {
    const x = -2.7 + i * 0.41, z = 1.75 + (i % 2) * 0.42
    r.add(0x46525a, extrude(regular(x, z, 0.13, 6), 0, 0.4, regular(x, z, 0.17, 6))); r.add(0x4e7a3a, extrude(regular(x, z, 0.14, 6), 0.4, 0.62, regular(x, z, 0.24, 6))); r.add(colors[(i * 5) % 6], extrude(regular(x, z, 0.24, 6), 0.62, 0.82, regular(x, z, 0.1, 6)))
  }
  return r.geometry()
}
/** Cast-iron lamp post with three lanterns. */
export function lamp() {
  const r = new Relief(), black = 0x24282b, glow = 0xe9dfc2, ring = (k: number, x = 0, z = 0) => regular(x, z, k, 8)
  r.add(black, extrude(ring(0.34), 0, 0.5, ring(0.3)), extrude(ring(0.24), 0.5, 1.1, ring(0.18)), extrude(ring(0.12), 1.1, 4, ring(0.09)), extrude(ring(0.16), 4, 4.25))
  for (const [x, z, y] of [[0, 0, 4.85], [-0.95, 0, 4.4], [0.95, 0, 4.4]]) {
    if (x) r.add(black, box(Math.min(0, x), Math.max(0, x), 4.02, 4.1, -0.05, 0.05), box(x - 0.05, x + 0.05, 4.02, y, -0.05, 0.05), box(x / 2 - 0.2, x / 2 + 0.2, 3.72, 3.8, -0.03, 0.03))
    else r.add(black, extrude(ring(0.07), 4.25, y))
    r.add(glow, extrude(ring(0.12, x, z), y, y + 0.55, ring(0.24, x, z))); r.add(black, extrude(ring(0.29, x, z), y + 0.55, y + 0.62), extrude(ring(0.27, x, z), y + 0.62, y + 0.85, ring(0.08, x, z)), extrude(ring(0.05, x, z), y + 0.85, y + 1.02))
  }
  return r.geometry()
}
export function bench() {
  const r = new Relief()
  r.add(0x7b5638, ...[0, 0.17, 0.34].map((x) => box(x - 0.25, x - 0.11, 0.43, 0.48, -1, 1)), box(0.27, 0.32, 0.58, 0.72, -1, 1), box(0.29, 0.34, 0.8, 0.94, -1, 1))
  r.add(0x2a2d2f, ...[-0.8, 0.8].map((z) => join(box(-0.25, 0.3, 0.36, 0.43, z - 0.04, z + 0.04), box(-0.22, -0.16, 0, 0.4, z - 0.04, z + 0.04), box(0.24, 0.3, 0, 0.94, z - 0.04, z + 0.04))))
  return r.geometry()
}

/** Furniture that gives way: `reach` is the half size that a machine has to touch. */
type Prop = { mesh: T.InstancedMesh; list: { x: number; z: number; yaw: number; down: boolean }[]; reach: [number, number]; flat: boolean }
export class PlazaView {
  /** Buildings, floor and furniture stay in the frame of the town hall; the trees use the map. */
  readonly group = new T.Group()
  readonly trees: Trees
  private props: Prop[] = []
  private pose = new T.Matrix4()
  private q = new T.Quaternion()
  constructor() {
    const g = new T.Group(), r = new Relief()
    g.position.set(ajuntamentFrame.origin[0], 0, ajuntamentFrame.origin[1])
    g.rotation.y = ajuntamentFrame.yaw
    g.add(floor(FLOORS, -0.075, 1.15), floor(RINGS, -0.055, 1.25), fountain())
    monument(r); hedges(r)
    const fixed = new T.Mesh(r.geometry(), coat)
    fixed.castShadow = fixed.receiveShadow = true
    g.add(fixed)
    const prop = (geo: T.BufferGeometry, list: [number, number, number][], reach: [number, number], flat: boolean) => {
      const mesh = new T.InstancedMesh(geo, coat, list.length)
      mesh.castShadow = mesh.receiveShadow = true
      g.add(mesh)
      this.props.push({ mesh, list: list.map(([x, z, yaw]) => ({ x, z, yaw, down: false })), reach, flat })
    }
    // Long side of the stalls: the mapped turn is that of their length from +x.
    prop(stall(), KIOSKS.map(([x, z, a]) => [x, z, a > 1 ? Math.PI / 2 : a]), [3.2, 1.6], true)
    prop(lamp(), LAMPS.map(([x, z], i) => [x, z, i < 13 ? Math.PI / 2 : i]), [0.3, 0.3], false)
    prop(bench(), BENCHES, [0.4, 1], true)
    this.group.add(g)
    this.trees = new Trees(TREES.map(([x, z, r, kind]) => [...toComplex(ajuntamentFrame, x, z), r, kind]))
    this.group.add(this.trees.group)
    this.group.name = 'plaza'
    this.replant()
  }
  private set(p: Prop, i: number) {
    const { x, z, yaw, down } = p.list[i]
    this.q.setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
    if (down && !p.flat) this.q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - 0.05))
    p.mesh.setMatrixAt(i, this.pose.compose(new T.Vector3(x, down && !p.flat ? 0.25 : 0, z), this.q, new T.Vector3(1, down && p.flat ? 0.12 : 1, 1)))
    p.mesh.instanceMatrix.needsUpdate = true
  }
  /** Stalls, lamps and benches are flattened like the trees. Coordinates are those of the map. */
  fell(x: number, z: number, reach: number, at = 0) {
    const [u, v] = toLocal(ajuntamentFrame, x, z)
    if (Math.hypot(u - 45, v + 25) > 170) return false
    this.trees.fell(x, z, reach, at)
    let hit = false
    for (const p of this.props) p.list.forEach((o, i) => {
      if (o.down) return
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = u - o.x, dz = v - o.z
      const a = Math.max(0, Math.abs(dx * c - dz * s) - p.reach[0]), b = Math.max(0, Math.abs(dx * s + dz * c) - p.reach[1])
      if (Math.hypot(a, b) > reach) return
      o.down = hit = true
      this.set(p, i)
    })
    return hit
  }
  update(dt: number) { return this.trees.update(dt) }
  /** Lamp posts still standing, on the map. */
  get lights(): XY[] { return this.props[1].list.filter((o) => !o.down).map((o) => toComplex(ajuntamentFrame, o.x, o.z)) }
  replant() {
    this.trees.replant()
    for (const p of this.props) p.list.forEach((o, i) => { o.down = false; this.set(p, i) })
    for (const p of this.props) p.mesh.computeBoundingSphere()
  }
}
