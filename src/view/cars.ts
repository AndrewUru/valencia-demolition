import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { XY } from '../geo/projection.ts'
import { isTurn, spaced, type Network, type Turn } from '../traffic/network.ts'
import { SIZES, type Kind, type Traffic } from '../traffic/traffic.ts'
import { both, Kit, lamp, loft, matt, metal, mirrored, pane, prism } from './kit.ts'
import { shadow } from './surfaces.ts'

/** Generic bodies looking along -x; they do not copy any real model. */
type Shape = { hood: number; tail: number; roof: number; belt: number; front: [number, number]; rear: [number, number]; axle: number }
const shapes: Record<Kind, Shape> = {
  compact: { hood: 0.72, tail: 0.88, roof: 1.46, belt: 0.92, front: [-1.12, -0.35], rear: [1.86, 1.42], axle: 1.24 },
  saloon: { hood: 0.72, tail: 0.94, roof: 1.42, belt: 0.92, front: [-1.02, -0.22], rear: [1.62, 0.92], axle: 1.36 },
  van: { hood: 0.86, tail: 1.05, roof: 1.98, belt: 1.12, front: [-1.95, -1.3], rear: [2.52, 2.42], axle: 1.6 },
}
export const WHEEL = 0.325
const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 })
const dark = 0x1a1d1f, glass = 0x26343b

/** Body without wheels. Painted parts take `color`. */
export function bodywork(kit: Kit, kind: Kind, color: number) {
  const s = shapes[kind], { length, width } = SIZES[kind], l = length / 2, w = width / 2
  kit.add(prism([[-l, 0.36], [-l, 0.58], [-l + 0.12, s.hood], [s.front[0], s.belt], [s.rear[0], s.belt + 0.02], [l - 0.06, s.tail], [l, 0.6], [l - 0.04, 0.36]], w, 0.09), color, paint)
  const cabin = (y: number, k: number, grow: number) => {
    const f = s.front[0] + (s.front[1] - s.front[0]) * k - grow, r = s.rear[0] + (s.rear[1] - s.rear[0]) * k + grow, z = w - 0.1 - k * (kind === 'van' ? 0.08 : 0.17) + grow
    return mirrored(y, [[f, z * 0.86], [f + 0.16, z], [r - 0.16, z], [r, z * 0.88]])
  }
  kit.add(loft([cabin(s.belt - 0.03, 0, 0), cabin(s.roof - 0.05, 1, 0)]), glass, pane)
  kit.add(loft([cabin(s.roof - 0.07, 0.98, 0.03), cabin(s.roof - 0.01, 1, 0.01), cabin(s.roof + 0.02, 1, -0.12)]), color, paint)
  for (const e of both) {
    const z = (k: number) => e * (w - 0.085 - k * (kind === 'van' ? 0.08 : 0.17)), y = s.belt - 0.02, top = s.roof - 0.05
    // Pillars, mirrors and handles.
    kit.rod(color, [s.front[0] + 0.1, y, z(0)], [s.front[1] + 0.1, top, z(1)], 0.045, paint, 0.04, 6)
    kit.rod(color, [s.rear[0] - 0.12, y, z(0)], [s.rear[1] - 0.12, top, z(1)], 0.07, paint, 0.06, 6)
    const mid = (s.front[1] + s.rear[1]) / 2 - 0.05
    kit.rod(dark, [mid, y, z(0)], [mid, top, z(1)], 0.045, matt, 0.04, 6)
    if (kind === 'van') kit.add(prism([[mid + 0.1, y], [s.rear[0] - 0.1, y], [s.rear[1] - 0.1, top], [mid + 0.1, top]], 0.03, 0.01, e * (w - 0.1)), color, paint)
    kit.chip(color, s.front[0] + 0.32, s.belt + 0.1, e * (w + 0.1), 0.12, 0.13, 0.17, paint)
    kit.chip(dark, mid + 0.14, s.belt - 0.13, e * (w + 0.005), 0.16, 0.03, 0.02, matt)
    kit.chip(dark, 0, 0.36, e * (w - 0.02), s.axle * 2 - 0.8, 0.1, 0.06, matt)
    // Arches, headlights and rear lights.
    for (const x of [-s.axle, s.axle]) kit.rod(dark, [x, WHEEL + 0.02, e * (w - 0.3)], [x, WHEEL + 0.02, e * (w + 0.006)], WHEEL + 0.075, matt, WHEEL + 0.075, 14)
    kit.chip(0xf7f4e6, -l + 0.05, 0.63, e * (w - 0.3), 0.14, 0.12, 0.36, matt)
    kit.chip(0x6d1512, l - 0.04, s.tail - 0.16, e * (w - 0.24), 0.1, 0.16, 0.3, matt)
  }
  kit.chip(dark, -l + 0.01, 0.47, 0, 0.06, 0.16, width * 0.6, matt)
  kit.chip(0xe8e8e2, -l - 0.015, 0.46, 0, 0.03, 0.11, 0.5, matt)
  kit.chip(0xe8e8e2, l + 0.005, 0.6, 0, 0.03, 0.11, 0.5, matt)
  kit.block(dark, 0, 0.3, 0, length - 0.3, 0.14, width - 0.25, matt)
}
export function tyre(kit: Kit, x: number, y: number, z: number, e: number) {
  kit.rod(0x17191a, [x, y, z - 0.1], [x, y, z + 0.1], WHEEL, matt, WHEEL, 16)
  kit.rod(0xa9aeb0, [x, y, z + e * 0.09], [x, y, z + e * 0.108], WHEEL * 0.66, metal, WHEEL * 0.62, 10)
}
export const axleOf = (kind: Kind) => shapes[kind].axle

const MAX = 64
const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
/** Every car in the streets, with a handful of draw calls. */
export class CarsView {
  readonly group = new T.Group()
  private kinds = new Map<Kind, { paint: T.InstancedMesh; trim: T.InstancedMesh[] }>()
  private blobs = new T.InstancedMesh(flat, shadow, MAX)
  private lights = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.12, 0.26), new T.MeshBasicMaterial({ color: 0xff2a18, toneMapped: false }), MAX * 2)
  private pose = new T.Matrix4()
  private local = new T.Matrix4()
  private tint = new T.Color()
  constructor() {
    const add = (m: T.InstancedMesh) => { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.group.add(m); return m }
    for (const kind of Object.keys(shapes) as Kind[]) {
      const kit = new Kit(matt), { width } = SIZES[kind], holder = new T.Group()
      bodywork(kit, kind, 0xffffff)
      for (const x of both) for (const e of both) tyre(kit, x * shapes[kind].axle, WHEEL, e * (width / 2 - 0.1), e)
      kit.build(holder, false)
      const parts = holder.children as T.Mesh[], own = parts.filter((m) => m.material === paint).map((m) => m.geometry)
      const rest = parts.filter((m) => m.material !== paint)
      const painted = add(new T.InstancedMesh(mergeGeometries(own)!, paint, MAX))
      painted.setColorAt(0, this.tint)
      painted.receiveShadow = true
      // Glass keeps its shine; everything else shares one material.
      const shiny = rest.filter((m) => m.material === pane).map((m) => m.geometry), dull = rest.filter((m) => m.material !== pane && m.material !== lamp).map((m) => m.geometry)
      this.kinds.set(kind, { paint: painted, trim: [add(new T.InstancedMesh(mergeGeometries(shiny)!, pane, MAX)), add(new T.InstancedMesh(mergeGeometries(dull)!, matt, MAX))] })
    }
    add(this.blobs)
    this.blobs.renderOrder = 2
    add(this.lights)
  }
  sync(traffic: Traffic) {
    const meshes = [...this.kinds.values()].flatMap((k) => [k.paint, ...k.trim])
    for (const m of [...meshes, this.blobs, this.lights]) m.count = 0
    for (const c of traffic.cars.slice(0, MAX)) {
      const { paint: body, trim } = this.kinds.get(c.kind)!, i = body.count
      this.pose.makeRotationY(c.heading).setPosition(c.x, 0, c.z)
      for (const m of [body, ...trim]) { m.setMatrixAt(i, this.pose); m.count++ }
      body.setColorAt(i, this.tint.setHex(c.paint))
      this.blobs.setMatrixAt(this.blobs.count++, this.local.makeScale(c.length * 1.25, 1, c.half * 3).setPosition(0, 0.03, 0).premultiply(this.pose))
      if (c.braking) for (const e of both)
        this.lights.setMatrixAt(this.lights.count++, this.local.makeTranslation(c.length / 2 + 0.01, shapes[c.kind].tail - 0.16, e * (c.half - 0.24)).premultiply(this.pose))
    }
    for (const m of [...meshes, this.blobs, this.lights]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.visible = m.count > 0
    }
  }
}

/** Arrows on the road that lead to the destination. */
export class Guide {
  readonly mesh = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: { value: 0 } },
    vertexShader: 'attribute vec2 lane; varying vec2 v; varying float far; void main(){ v=lane; vec4 p=modelViewMatrix*vec4(position,1.); far=-p.z; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 v; varying float far; uniform float time;
      void main(){ float a=fract((v.y+abs(v.x)*1.1-time*6.)/5.); float mark=smoothstep(.0,.05,a)*(1.-smoothstep(.34,.4,a));
        gl_FragColor=vec4(.08,.62,1.,(.2+.62*mark)*(1.-smoothstep(240.,420.,far))*(1.-smoothstep(.85,1.,abs(v.x)))); }`,
  }))
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.visible = false
  }
  show(line?: XY[]) {
    this.mesh.visible = !!line && line.length > 1
    if (!this.mesh.visible) return
    const points = spaced(line!, 5), position: number[] = [], lane: number[] = [], index: number[] = []
    let run = 0
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      if (i) run += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1])
      for (const e of both) { position.push(p[0] - ((b[1] - a[1]) / l) * 0.8 * e, 0.05, p[1] + ((b[0] - a[0]) / l) * 0.8 * e); lane.push(e, -run) }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
    })
    this.mesh.geometry.dispose()
    const g = (this.mesh.geometry = new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('lane', new T.Float32BufferAttribute(lane, 2))
    g.setIndex(index)
  }
  update(now: number) { this.mesh.material.uniforms.time.value = (now / 1000) % 1000 }
}

/** Lanes, their direction, junctions and the way of each car, to check the network by eye. */
export class RoadsDebug {
  readonly group = new T.Group()
  private live = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false }))
  private net: Network
  private still = new T.LineSegments(new T.BufferGeometry(), this.live.material)
  private at = { x: Infinity, z: Infinity }
  constructor(net: Network) {
    this.net = net
    this.group.visible = false
    this.live.frustumCulled = false
    this.live.renderOrder = 21
    this.still.frustumCulled = false
    this.still.renderOrder = 20
    this.group.add(this.still, this.live)
  }
  toggle() { return (this.group.visible = !this.group.visible) }
  /** Only the streets nearby: the whole city is too much to read. */
  private around(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 120) return
    this.at = { x, z }
    const lines = new Lines(), turns = new Set<Turn>()
    for (const l of this.net.around(x, z, 450)) {
      for (const t of l.out) turns.add(t)
      const color = [0, 0x6fd0ff, 0xffe45c, 0xffb43c, 0xff5a4a][l.link.rank]
      lines.path(l.path.points, 0.12, color)
      for (let s = Math.min(6, l.path.length / 2); s < l.path.length; s += 18) {
        const p = l.path.at(s)
        for (const e of both) lines.add([p.x, p.z], [p.x - p.dx * 1.4 - p.dz * e * 0.8, p.z - p.dz * 1.4 + p.dx * e * 0.8], 0.12, color)
      }
      const p = l.path.at(l.path.length - l.stop)
      lines.add([p.x - p.dz * 1.3, p.z + p.dx * 1.3], [p.x + p.dz * 1.3, p.z - p.dx * 1.3], 0.12, 0xffffff)
    }
    for (const t of turns) lines.path(t.path.points, 0.1, 0x8f7bff)
    lines.into(this.still.geometry)
  }
  sync(traffic: Traffic, x: number, z: number) {
    if (!this.group.visible) return
    this.around(x, z)
    const lines = new Lines()
    for (const c of traffic.cars) {
      if (c.wreck) continue
      c.route.forEach((t, i) => {
        if (i < 6) lines.path(i ? t.path.points : t.path.cut(Math.min(c.s, t.path.length - 0.1), t.path.length), 0.35, isTurn(t) && c.claims.includes(t) ? 0xff2255 : 0x3dff8b)
      })
    }
    lines.into(this.live.geometry)
  }
}
class Lines {
  private position: number[] = []
  private color: number[] = []
  private tint = new T.Color()
  add(a: XY, b: XY, y: number, color: number) {
    this.tint.setHex(color)
    this.position.push(a[0], y, a[1], b[0], y, b[1])
    for (let i = 0; i < 2; i++) this.color.push(this.tint.r, this.tint.g, this.tint.b)
  }
  path(points: XY[], y: number, color: number) { for (let i = 1; i < points.length; i++) this.add(points[i - 1], points[i], y, color) }
  into(g: T.BufferGeometry) {
    g.dispose()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
  }
}
