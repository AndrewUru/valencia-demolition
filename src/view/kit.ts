import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { random } from '../config.ts'
import type { V3 } from './batch.ts'
import { shine } from './air.ts'
import { surface } from './surfaces.ts'

/** Modelling tools for the war machines. Every model looks along -x. */
export const both = [-1, 1]

// Camouflage is projected along the axes of the model, so no part needs its own mapping.
const blotches = surface(512, 512, (c) => {
  const r = random(77)
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, 512, 512)
  for (const color of ['#a58f74', '#76836f', '#a58f74', '#6c7769'])
    for (let i = 0; i < 7; i++) {
      c.fillStyle = color
      c.beginPath()
      const x = r() * 512, y = r() * 512, s = 34 + r() * 52, n = 11
      const edge = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2, d = s * (0.55 + r() * 0.75)
        return [x + Math.cos(a) * d * 1.7, y + Math.sin(a) * d * 0.8]
      })
      const middle = (k: number) => [(edge[k % n][0] + edge[(k + 1) % n][0]) / 2, (edge[k % n][1] + edge[(k + 1) % n][1]) / 2]
      c.moveTo(middle(0)[0], middle(0)[1])
      for (let k = 1; k <= n; k++) c.quadraticCurveTo(edge[k % n][0], edge[k % n][1], middle(k)[0], middle(k)[1])
      c.fill()
    }
  // Scuffs and stains.
  for (let i = 0; i < 900; i++) {
    c.fillStyle = r() > 0.5 ? '#ffffff18' : '#1c1a1420'
    c.fillRect(r() * 512, r() * 512, 1 + r() * 12, 1 + r() * 3)
  }
})
blotches.wrapS = blotches.wrapT = T.MirroredRepeatWrapping
/** Paint with camouflage. `dust` is the height up to which dirt climbs from the ground. */
export function camouflage(scale: number, dust = 0) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.12 })
  mat.onBeforeCompile = (s) => {
    s.uniforms.blotches = { value: blotches }
    s.uniforms.spread = { value: scale }
    s.uniforms.dust = { value: dust }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace, vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position; vFace = abs(normal);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D blotches;\nuniform float spread, dust;\nvarying vec3 vPlace, vFace;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 spot = vFace.y > max(vFace.x, vFace.z) ? vPlace.xz : vFace.z > vFace.x ? vPlace.xy : vPlace.zy;
      diffuseColor.rgb *= texture2D(blotches, spot * spread + 0.37).rgb;
      if (dust > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.34, 0.24), 0.6 * (1.0 - smoothstep(0.1, dust, vPlace.y)));`)
  }
  mat.customProgramCacheKey = () => 'camouflage'
  return mat
}
export const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.55 })
export const matt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 })
export const pane = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.65 })
export const lamp = shine(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))

/** Stencilled lettering without a background. */
export function stencil(text: string, color: string) {
  return new T.MeshStandardMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.8,
    map: surface(256, 96, (c) => {
      c.clearRect(0, 0, 256, 96)
      c.fillStyle = color
      c.font = '800 70px Inter, Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, 128, 50, 240)
    }),
  })
}

/** Closed skin through rings with the same number of points. Always faces outwards. */
export function loft(rings: V3[][], smooth = false): T.BufferGeometry {
  const n = rings[0].length, wall: number[] = [], caps: number[] = []
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < n; k++) {
      const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n
      wall.push(a, b, d, a, d, c)
    }
  const last = (rings.length - 1) * n
  for (let k = 1; k + 1 < n; k++) caps.push(0, k + 1, k, last, last + k, last + k + 1)
  const points = rings.flat()
  let volume = 0
  for (const list of [wall, caps])
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = [points[list[i]], points[list[i + 1]], points[list[i + 2]]]
      volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
    }
  const make = (list: number[], soft: boolean) => {
    const order = volume < 0 ? list.map((_, i) => list[i - (i % 3) + 2 - (i % 3)]) : list
    let geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
    geo.setIndex(order)
    if (!soft) geo = geo.toNonIndexed()
    geo.computeVertexNormals()
    return soft ? geo.toNonIndexed() : geo
  }
  return mergeGeometries([make(wall, smooth), make(caps, false)])!
}
/** Side outline (x, y) given a width, with bevelled edges. */
export function prism(outline: [number, number][], half: number, bevel = 0.05, z = 0) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cy = outline.reduce((s, p) => s + p[1], 0) / outline.length
  const ring = (at: number, inset: number): V3[] => outline.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1
    return [x - ((x - cx) / l) * inset, y - ((y - cy) / l) * inset, z + at]
  })
  return loft([ring(-half, bevel), ring(-half + bevel, 0), ring(half - bevel, 0), ring(half, bevel)])
}
/** Ring at a height, given only its +z half from front to back. */
export const mirrored = (y: number, half: [number, number][]): V3[] => [
  ...half.map(([x, z]): V3 => [x, y, z]), ...[...half].reverse().map(([x, z]): V3 => [x, y, -z]),
]
/** Rounded cross-section at a given x. Larger exponents are boxier. */
export function section(x: number, y: number, up: number, down: number, half: number, z = 0, n = 20, power = 3): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    const e = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power)
    return [x, y + e(s) * (s > 0 ? up : down), z + e(c) * half]
  })
}
/** Wing-like surface between two chords: [front, back, y, z] at each end. */
export function foil(a: [number, number, number, number], b: [number, number, number, number], thick: number, vertical = false) {
  const ring = ([x0, x1, y, z]: [number, number, number, number], t: number): V3[] =>
    [[0, 0], [0.12, 0.7], [0.35, 1], [0.7, 0.6], [1, 0.05], [1, -0.05], [0.7, -0.45], [0.35, -0.75], [0.12, -0.55]].map(([u, h]) =>
      vertical ? [x0 + (x1 - x0) * u, y, z + (h * t) / 2] : [x0 + (x1 - x0) * u, y + (h * t) / 2, z])
  return loft([ring(a, thick), ring(b, thick * 0.55)], false)
}

const at = new T.Vector3(), turn = new T.Quaternion(), one = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0)
/** Collects shapes and merges them into one mesh per material. */
export class Kit {
  private bins = new Map<T.Material, T.BufferGeometry[]>()
  private body: T.Material
  constructor(body: T.Material) {
    this.body = body
  }
  add(geo: T.BufferGeometry, color: number, mat: T.Material = this.body, place?: T.Matrix4) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone()
    if (place) g = g.applyMatrix4(place)
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    const c = new T.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    const bin = this.bins.get(mat)
    if (bin) bin.push(g)
    else this.bins.set(mat, [g])
    return this
  }
  /** Box with softened edges; `tilt` turns it around z, then `swing` around y. */
  block(color: number, x: number, y: number, z: number, w: number, h: number, d: number, mat?: T.Material, tilt = 0, swing = 0, roll = 0) {
    const r = Math.min(0.05, Math.min(w, h, d) * 0.24)
    return this.add(new RoundedBoxGeometry(w, h, d, 1, r), color, mat, new T.Matrix4().compose(at.set(x, y, z), turn.setFromEuler(new T.Euler(roll, swing, tilt, 'YZX')), one))
  }
  /** Plain box for tiny details. */
  chip(color: number, x: number, y: number, z: number, w: number, h: number, d: number, mat?: T.Material, tilt = 0, swing = 0) {
    return this.add(new T.BoxGeometry(w, h, d), color, mat, new T.Matrix4().compose(at.set(x, y, z), turn.setFromEuler(new T.Euler(0, swing, tilt, 'YZX')), one))
  }
  rod(color: number, a: V3, b: V3, r: number, mat?: T.Material, r2 = r, sides = 14) {
    const dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = dir.length()
    return this.add(new T.CylinderGeometry(r2, r, l, sides), color, mat,
      new T.Matrix4().compose(at.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), turn.setFromUnitVectors(up, dir.normalize()), one))
  }
  ball(color: number, x: number, y: number, z: number, r: number, mat?: T.Material) {
    return this.add(new T.SphereGeometry(r, 20, 14), color, mat, new T.Matrix4().makeTranslation(x, y, z))
  }
  /** Small studs between two points. */
  studs(color: number, a: V3, b: V3, count: number, axis: V3, r = 0.028) {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5, p = a.map((v, k) => v + (b[k] - v) * t) as V3
      this.rod(color, p, p.map((v, k) => v + axis[k] * 0.03) as V3, r, metal, r, 6)
    }
    return this
  }
  build(parent: T.Object3D, shadows = true) {
    for (const [mat, list] of this.bins) {
      const mesh = new T.Mesh(mergeGeometries(list)!, mat)
      mesh.castShadow = shadows && mat !== lamp
      mesh.receiveShadow = mat !== lamp
      parent.add(mesh)
    }
    return parent
  }
}
export function decal(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, side: number) {
  const m = new T.Mesh(new T.PlaneGeometry(w, w * 0.375), mat)
  m.position.set(x, y, z)
  if (side < 0) m.rotation.y = Math.PI
  parent.add(m)
}

type Circle = { x: number; y: number; r: number }
/** Running gear: links laid around the outer wheels, turning with the distance travelled by each side. */
export function runningGear(parent: T.Object3D, o: { side: number; width: number; wheels: Circle[]; idler: Circle; sprocket: Circle; rubber: number; hub: number }) {
  const { side, width } = o, thick = 0.07
  const points: [number, number][] = [o.idler, o.sprocket, ...o.wheels].flatMap((c) =>
    Array.from({ length: 40 }, (_, i): [number, number] => [c.x + Math.cos((i * Math.PI) / 20) * (c.r + thick / 2), c.y + Math.sin((i * Math.PI) / 20) * (c.r + thick / 2)]))
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const chain = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2)
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  const belt = [...chain(points), ...chain([...points].reverse())]
  const lengths = belt.map((p, i) => Math.hypot(belt[(i + 1) % belt.length][0] - p[0], belt[(i + 1) % belt.length][1] - p[1]))
  const total = lengths.reduce((a, b) => a + b, 0), count = Math.round(total / 0.2), pitch = total / count

  const link = new Kit(matt), w = pitch * 0.84
  link.chip(0x3a3b38, 0, 0, 0, w, thick, width).chip(0x25272a, 0, -0.045, 0, w * 0.5, 0.05, width * 0.94).chip(0x4b4c48, 0, 0.07, 0, w * 0.4, 0.1, 0.07)
  for (const s of both) link.chip(0x5a5a54, 0, 0, s * width * 0.49, pitch, 0.045, 0.05)
  const wheel = new Kit(matt), d = width * 0.38
  for (const s of both) {
    wheel.rod(o.rubber, [0, 0, s * d * 0.35], [0, 0, s * d * 1.25], 1, matt, 1, 24)
    wheel.rod(o.hub, [0, 0, s * d * 0.4], [0, 0, s * d * 1.3], 0.78, matt, 0.74, 20)
    wheel.rod(0x2b2e2f, [0, 0, s * d], [0, 0, s * d * 1.33], 0.52, matt, 0.42, 18)
    wheel.rod(o.hub, [0, 0, s * d], [0, 0, s * d * 1.52], 0.24, metal, 0.2, 12)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      wheel.rod(0x8a8d86, [Math.cos(a) * 0.63, Math.sin(a) * 0.63, s * d * 1.2], [Math.cos(a) * 0.63, Math.sin(a) * 0.63, s * d * 1.4], 0.06, metal, 0.06, 6)
    }
  }
  const cog = new Kit(matt)
  for (const s of both) {
    cog.rod(0x4a4d4b, [0, 0, s * d * 0.8], [0, 0, s * d * 1.15], 0.86, metal, 0.86, 22)
    cog.rod(o.hub, [0, 0, s * d], [0, 0, s * d * 1.45], 0.55, matt, 0.4, 16)
    for (let i = 0; i < 11; i++) {
      const a = (i * Math.PI * 2) / 11
      cog.chip(0x5c5f5b, Math.cos(a) * 0.93, Math.sin(a) * 0.93, s * d, 0.24, 0.16, d * 0.3, metal, a)
    }
  }
  const instanced = (kit: Kit, n: number) => kit.build(new T.Group()).children.map((m) => {
    const mesh = new T.InstancedMesh((m as T.Mesh).geometry, (m as T.Mesh).material, n)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  })
  const round = [...o.wheels, o.idler]
  const links = instanced(link, count * 2), wheels = instanced(wheel, round.length * 2), cogs = instanced(cog, 2)
  const pose = new T.Matrix4(), scale = new T.Vector3(), axis = new T.Vector3(0, 0, 1)
  const put = (list: T.InstancedMesh[], i: number, x: number, y: number, z: number, angle: number, r = 1) => {
    pose.compose(at.set(x, y, z), turn.setFromAxisAngle(axis, angle), scale.set(r, r, 1))
    for (const m of list) m.setMatrixAt(i, pose)
  }
  const shown = [NaN, NaN]
  return (left: number, right: number) => {
    // Looking along -x, the left side of the machine is +z.
    ;[right, left].forEach((travel, k) => {
      if (travel === shown[k]) return
      shown[k] = travel
      const z = both[k] * side
      let i = 0, from = 0, s = ((travel % pitch) + pitch) % pitch
      for (let n = 0; n < count; n++, s += pitch) {
        while (s > from + lengths[i] && i < belt.length - 1) from += lengths[i++]
        const a = belt[i], b = belt[(i + 1) % belt.length], t = (s - from) / lengths[i]
        put(links, k * count + n, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z, Math.atan2(b[1] - a[1], b[0] - a[0]))
      }
      round.forEach((c, j) => put(wheels, k * round.length + j, c.x, c.y, z, travel / c.r, c.r))
      put(cogs, k, o.sprocket.x, o.sprocket.y, z, travel / o.sprocket.r, o.sprocket.r)
      for (const m of [...links, ...wheels, ...cogs]) m.instanceMatrix.needsUpdate = true
    })
  }
}
