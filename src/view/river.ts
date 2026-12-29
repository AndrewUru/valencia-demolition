import * as T from 'three'
import type { XY } from '../geo/projection.ts'
import { dist, mix } from '../geo/projection.ts'
import { drape, piers, RAIL, SLAB, spans, type River } from '../geo/river.ts'
import { base, GRASS, GROUND, PAVED, Sheet, triangles } from './garden.ts'
import { grain } from './grain.ts'

type P = [number, number, number]
/** The street surface lies this far below the level on which machines stand. */
const SKIN = 0.1
const STONE = 0xc7b48f, CONCRETE = 0xb9b4a8, CAP = 0xd6c8a8, STEEL = 0x5d676b, WHITE = 0xf1f0ea
const petals = [0xd8416b, 0xe9698c, 0xc92f3f, 0xf0e4e8, 0xe58a3c]

/** Masonry: `course` holds metres along the wall, height and how strongly the joints show. */
const masonry = new T.MeshLambertMaterial({ vertexColors: true })
masonry.onBeforeCompile = (s) => {
  s.uniforms.grain = grain
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 course; varying vec3 vCourse; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCourse = course; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCourse; varying float vFar; uniform sampler2D grain;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float row = floor(vCourse.y / .55);
      vec2 cell = vec2(vCourse.x / 1.15 + mod(row, 2.) * .5, vCourse.y / .55);
      vec2 d = abs(fract(cell - .5) - .5), w = fwidth(cell) + .02;
      float joint = max(1. - smoothstep(0., w.x, d.x), 1. - smoothstep(0., w.y, d.y));
      float tone = fract(sin(dot(vec2(floor(cell.x), row), vec2(12.9, 78.2))) * 43758.5);
      float close = vCourse.z * (1. - smoothstep(40., 160., vFar));
      diffuseColor.rgb *= .86 + texture2D(grain, vCourse.xy * .05).r * .24;
      diffuseColor.rgb *= 1. + close * ((tone - .5) * .16 - joint * .22);`)
}

/** Flat faces with their own normals, drawn together. */
class Faces {
  position: number[] = []
  normal: number[] = []
  color: number[] = []
  course: number[] = []
  private tint = new T.Color()
  private a = new T.Vector3()
  private b = new T.Vector3()
  /** Corners in order around the face; it is seen from the side that `out` points to. */
  face(points: P[], out: P, color: number, joints = 0, along = 0): void {
    const [p, q, r] = points, n = this.a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(this.b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]))
    if (n.lengthSq() < 1e-10 && points.length > 3) return this.face([...points.slice(1), p], out, color, joints, along)
    const turned = n.x * out[0] + n.y * out[1] + n.z * out[2] < 0
    n.normalize().multiplyScalar(turned ? -1 : 1)
    this.tint.setHex(color)
    const put = (v: P) => {
      this.position.push(...v)
      this.normal.push(n.x, n.y, n.z)
      this.color.push(this.tint.r, this.tint.g, this.tint.b)
      this.course.push(along + Math.hypot(v[0] - p[0], v[2] - p[2]), v[1] + 20, joints)
    }
    for (let i = 2; i < points.length; i++) for (const v of turned ? [p, points[i], points[i - 1]] : [p, points[i - 1], points[i]]) put(v)
  }
  /** Straight bar of square section between two points. */
  bar(a: P, b: P, width: number, color: number) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const s = new T.Vector3(0, 1, 0).cross(d)
    if (s.lengthSq() < 1e-6) s.set(1, 0, 0)
    s.normalize()
    const t = d.clone().cross(s), w = width / 2
    const at = (p: P, i: number, j: number): P => [p[0] + (s.x * i + t.x * j) * w, p[1] + (s.y * i + t.y * j) * w, p[2] + (s.z * i + t.z * j) * w]
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = [[i || 1, j || 1], [i || -1, j || -1]]
      this.face([at(a, c[0][0], c[0][1]), at(b, c[0][0], c[0][1]), at(b, c[1][0], c[1][1]), at(a, c[1][0], c[1][1])], [s.x * i + t.x * j, s.y * i + t.y * j, s.z * i + t.z * j], color)
    }
  }
  mesh() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setAttribute('course', new T.Float32BufferAttribute(this.course, 3))
    const m = new T.Mesh(g, masonry)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
const up = ([x, z]: XY, y: number): P => [x, y, z]
const shift = (p: XY, n: XY, d: number): XY => [p[0] + n[0] * d, p[1] + n[1] * d]

/** The sunken garden: its floor and walls, the bridges across and the slopes that lead down. */
export function riverScene(river: River) {
  const root = new T.Group(), { map, depth } = river
  root.name = 'river'
  const bed = new Sheet(), top = new Sheet()
  for (const p of drape(triangles(map.outline), river)) bed.add([p], 0x85905a, GRASS, river.bed(...p) - SKIN)
  for (const b of map.bridges) for (const r of b.rings) top.add(triangles(r), GROUND, PAVED, -SKIN)

  // Faces are gathered by stretches of the river, so that those out of sight are not drawn.
  const parts = new Map<number, Faces>()
  const near = (p: XY) => {
    const k = Math.floor(p[0] / 400)
    let f = parts.get(k)
    if (!f) parts.set(k, (f = new Faces()))
    return f
  }
  /** Solid parapet along an edge; `n` points to the side where machines are. */
  const parapet = (a: XY, b: XY, n: XY, ya: number, yb: number, color: number, joints: number) => {
    const f = near(a), c = shift(a, n, 0.32), d = shift(b, n, 0.32), back: P = [-n[0], 0, -n[1]]
    f.face([up(a, ya - SKIN), up(b, yb - SKIN), up(b, yb + RAIL), up(a, ya + RAIL)], back, color, joints)
    f.face([up(c, ya - SKIN), up(d, yb - SKIN), up(d, yb + RAIL), up(c, ya + RAIL)], [n[0], 0, n[1]], color, joints)
    f.face([up(a, ya + RAIL), up(b, yb + RAIL), up(d, yb + RAIL), up(c, ya + RAIL)], [0, 1, 0], CAP)
    for (const [p, q, y, s] of [[a, c, ya, -1], [b, d, yb, 1]] as const)
      f.face([up(p, y - SKIN), up(q, y - SKIN), up(q, y + RAIL), up(p, y + RAIL)], [(b[0] - a[0]) * s, 0, (b[1] - a[1]) * s], color)
  }
  for (const { a, b, n, foot, open } of river.banks) {
    near(a).face([up(a, foot[0] - SKIN), up(b, foot[1] - SKIN), up(b, -SKIN), up(a, -SKIN)], [-n[0], 0, -n[1]], STONE, 1)
    if (!open) parapet(a, b, n, 0, 0, STONE, 1)
  }

  const blooms: { at: XY; color: number }[] = []
  for (const { a, b, n, bridge } of river.rails) {
    const f = near(a), style = bridge!.style, stone = style === 'stone', color = stone ? STONE : style === 'comb' ? WHITE : CONCRETE
    f.face([up(a, -SLAB - SKIN), up(b, -SLAB - SKIN), up(b, -SKIN), up(a, -SKIN)], [-n[0], 0, -n[1]], color, stone ? 1 : 0)
    if (stone || style === 'flowers') parapet(a, b, n, 0, 0, color, stone ? 1 : 0)
    const l = dist(a, b)
    if (style === 'flowers') for (let s = 0.4; s < l; s += 0.8) blooms.push({ at: shift(mix(a, b, s / l), n, 0.16), color: petals[blooms.length % 7 % petals.length] })
    if (stone || style === 'flowers') continue
    const c = shift(a, n, 0.12), d = shift(b, n, 0.12), tone = style === 'comb' ? WHITE : STEEL
    for (const y of [0.35, RAIL - 0.04]) f.bar(up(c, y), up(d, y), 0.08, tone)
    const count = Math.max(1, Math.round(l / 2.4))
    for (let i = 0; i <= count; i++) f.bar(up(mix(c, d, i / count), -SKIN), up(mix(c, d, i / count), RAIL - 0.04), 0.09, tone)
  }
  // Undersides, dark by themselves because no light reaches them.
  for (const b of map.bridges) for (const r of b.rings) {
    const t = triangles(r)
    for (let i = 0; i < t.length; i += 3) near(t[i]).face([up(t[i], -SLAB - SKIN), up(t[i + 1], -SLAB - SKIN), up(t[i + 2], -SLAB - SKIN)], [0, -1, 0], b.style === 'stone' ? STONE : CONCRETE)
  }
  for (const { ring, seed, base: foot = 0 } of piers(river)) {
    const c: XY = [ring.reduce((n, p) => n + p[0], 0) / ring.length, ring.reduce((n, p) => n + p[1], 0) / ring.length]
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], m = mix(p, q, 0.5)
      near(c).face([up(p, foot - SKIN), up(q, foot - SKIN), up(q, -SLAB - SKIN), up(p, -SLAB - SKIN)], [m[0] - c[0], 0, m[1] - c[1]], seed ? STONE : CONCRETE, seed ? 0.6 : 0)
    })
  }
  for (const s of spans(river)) {
    const l = dist(s.from, s.to), u: XY = [(s.to[0] - s.from[0]) / l, (s.to[1] - s.from[1]) / l], v: XY = [-u[1], u[0]]
    const at = (d: number, e: number) => shift(shift(s.from, u, d), v, e), f = near(s.from)
    if (s.bridge.arches) {
      // Vaults between the piers and the walls that fill the space up to the street.
      const ends = [0, ...s.piers, l], crown = -SLAB - 0.35, w = s.half - 0.05
      for (let k = 1; k < ends.length; k++) {
        const lo = ends[k - 1] + (k > 1 ? s.thick / 2 : 0), hi = ends[k] - (k < ends.length - 1 ? s.thick / 2 : 0), spring = river.bed(...at((lo + hi) / 2, 0)) + 1.3
        const N = 12, curve = Array.from({ length: N + 1 }, (_, i) => { const t = -Math.cos((i / N) * Math.PI); return [(lo + hi) / 2 + ((hi - lo) / 2) * t, spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - t * t))] })
        for (let i = 1; i <= N; i++) {
          const [a, ya] = curve[i - 1], [b, yb] = curve[i], inward: P = [u[0] * ((lo + hi) / 2 - (a + b) / 2), -4, u[1] * ((lo + hi) / 2 - (a + b) / 2)]
          f.face([up(at(a, -w), ya), up(at(b, -w), yb), up(at(b, w), yb), up(at(a, w), ya)], inward, STONE)
          for (const e of [-1, 1]) f.face([up(at(a, w * e), ya), up(at(b, w * e), yb), up(at(b, w * e), -SLAB - SKIN), up(at(a, w * e), -SLAB - SKIN)], [v[0] * e, 0, v[1] * e], STONE, 0.8, a)
        }
      }
    }
    if (s.bridge.style === 'comb') {
      // Steel arch 14 m high, leaning at 70 degrees over one side, with its hangers.
      const H = 14, lean = H / Math.tan((70 * Math.PI) / 180), N = 28, edge = s.half - 1
      const rib = (t: number): P => { const h = H * (1 - (2 * t - 1) ** 2); return up(at(l * t, edge - (lean * h) / H), h) }
      for (let i = 0; i < N; i++) f.bar(rib(i / N), rib((i + 1) / N), 1.1, WHITE)
      for (let i = 2; i < N - 1; i++) f.bar(up(at((l * i) / N, edge), 0), rib(i / N), 0.22, WHITE)
    }
  }

  const { landing, run, wide } = map
  for (const r of map.ramps) {
    const at = (s: number, w: number) => shift(shift(r.at, r.along, s), r.in, w), f = near(r.at), out: P = [r.in[0], 0, r.in[1]], n: XY = [-r.in[0], -r.in[1]]
    const y = (s: number) => -depth * Math.max(0, (s - landing) / run)
    // Joints every few metres also keep the pieces of the parapet short.
    const steps = [0, landing, ...Array.from({ length: 16 }, (_, i) => landing + ((i + 1) * run) / 16)]
    f.face([up(at(0, -1), -depth - SKIN), up(at(0, wide), -depth - SKIN), up(at(0, wide), -SKIN), up(at(0, -1), -SKIN)], [-r.along[0], 0, -r.along[1]], STONE, 1)
    parapet(at(0, 0), at(0, wide), r.along, 0, 0, STONE, 1)
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1], b = steps[i]
      f.face([up(at(a, -1), y(a) - SKIN), up(at(b, -1), y(b) - SKIN), up(at(b, wide), y(b) - SKIN), up(at(a, wide), y(a) - SKIN)], [0, 1, 0], 0xb4a992)
      f.face([up(at(a, wide), -depth - SKIN), up(at(b, wide), -depth - SKIN), up(at(b, wide), y(b) - SKIN), up(at(a, wide), y(a) - SKIN)], out, STONE, 1, a)
      if (y(b) > 0.8 - depth) parapet(at(a, wide), at(b, wide), n, y(a), y(b), STONE, 1)
    }
  }

  const floor = bed.mesh(base), deck = top.mesh(base)
  floor.name = 'riverbed'
  floor.renderOrder = deck.renderOrder = 1
  deck.name = 'decks'
  root.add(floor, deck)
  for (const f of parts.values()) { const m = f.mesh(); m.name = 'masonry'; root.add(m) }
  if (blooms.length) {
    const flowers = new T.InstancedMesh(new T.IcosahedronGeometry(0.42, 0), new T.MeshLambertMaterial({ flatShading: true }), blooms.length), m = new T.Matrix4(), c = new T.Color()
    blooms.forEach(({ at, color }, i) => {
      flowers.setMatrixAt(i, m.makeRotationY(i * 1.7).setPosition(at[0], RAIL + 0.18, at[1]))
      flowers.setColorAt(i, c.setHex(color))
    })
    flowers.name = 'flowers'
    root.add(flowers)
  }
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false })
  return root
}
