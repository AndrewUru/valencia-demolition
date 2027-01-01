import * as T from 'three'
import type { Flyover } from '../geo/flyover.ts'
import { Batch, paint, solid, type V3 } from './batch.ts'

/** One indexed mesh for strips which follow the horizontal and vertical alignment. */
class Strips {
  vertices: number[] = []
  colors: number[] = []
  indices: number[] = []
  quad(color: number, a: V3, b: V3, c: V3, d: V3) {
    const i = this.vertices.length / 3, rgb = new T.Color(color)
    this.vertices.push(...a, ...b, ...c, ...d)
    for (let j = 0; j < 4; j++) this.colors.push(rgb.r, rgb.g, rgb.b)
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  mesh() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: T.DoubleSide }))
    m.castShadow = m.receiveShadow = true
    return m
  }
}

/** Streetlights use a shared falloff texture, without a point light per pole. */
function pool() {
  const size = 32, pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + 0.5) / size * 2 - 1, y = (Math.floor(i / size) + 0.5) / size * 2 - 1
    pixels.set([255, 197, 125, Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 2)], i * 4)
  }
  const map = new T.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending })
}

export class FlyoverView {
  readonly group = new T.Group()
  readonly heads: T.InstancedMesh
  private detail = new Batch()
  private lamps = new T.MeshBasicMaterial({ toneMapped: false })
  private pools = pool()
  private bridge: Flyover
  constructor(b: Flyover) {
    this.bridge = b
    this.group.name = 'Giorgeta – Peris i Valero'
    const deck = new Strips(), supports = new Batch(), trim = this.detail
    const at = (s: number, w: number, h: number): V3 => {
      const [x, z] = b.place(s, w)
      return [x, b.profile.y(s) + h, z]
    }
    const concrete = 0xc3b9a6, shadow = 0x726f69, steel = 0x456470, white = 0xeae3cf
    const stops = [0, b.railStart, ...b.span, b.end, b.axis.length]
    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1], to = stops[i], n = Math.ceil((to - from) / 2.5)
      for (let j = 0; j < n; j++) {
        const s = from + (to - from) * j / n, t = from + (to - from) * (j + 1) / n
        const u = b.half(s), v = b.half(t), open = b.open((s + t) / 2)
        const strip = (color: number, a: number, h: number, c: number, k: number, d = a, f = c) =>
          deck.quad(color, at(s, a, h), at(s, c, k), at(t, f, k), at(t, d, h))
        strip(0x474b4e, -u, 0.045, u, 0.045, -v, v)
        if (s < b.railStart || t > b.end) continue
        if (open) strip(shadow, u, -b.slab, -u, -b.slab, v, -v)
        strip(concrete, -0.22, 0.84, 0.22, 0.84)
        for (const e of [-1, 1]) {
          const a = u * e, c = v * e
          strip(0xa6a198, e * 0.22, 0.84, e * 0.22, 0.04)
          strip(white, e * 0.57, 0.065, e * 0.7, 0.065)
          strip(white, a - e * 0.87, 0.065, a - e * 0.71, 0.065, c - e * 0.87, c - e * 0.71)
          strip(concrete, a - e * 0.32, 0.04, a - e * 0.32, 0.85, c - e * 0.32, c - e * 0.32)
          strip(0xdcd6c8, a - e * 0.32, 0.85, a, 0.85, c - e * 0.32, c)
          strip(concrete, a, 0.85, a, -0.35, c, c)
          strip(steel, a, -0.35, a, -0.63, c, c)
          if (open) {
            strip(shadow, a, -0.63, a, -b.slab, c, c)
            for (const w of [2, 6]) {
              strip(0x858077, e * (w - 0.38), -b.slab, e * (w - 0.38), -1.42)
              strip(0x858077, e * (w + 0.38), -b.slab, e * (w + 0.38), -1.42)
              strip(0x636261, e * (w - 0.38), -1.42, e * (w + 0.38), -1.42)
            }
          } else {
            const ground = (p: number, w: number): V3 => { const [x, z] = b.place(p, w); return [x, 0, z] }
            deck.quad(j % 3 ? 0xb5ab9a : 0xada593, at(s, a, -0.63), ground(s, a), ground(t, c), at(t, c, -0.63))
          }
        }
      }
    }
    for (const s of b.span) {
      const w = b.half(s)
      deck.quad(shadow, at(s, -w, -b.slab), at(s, w, -b.slab), at(s, w, -b.profile.y(s)), at(s, -w, -b.profile.y(s)))
    }
    for (const s of b.piers) {
      const p = b.axis.at(s), y = b.profile.y(s)
      supports.origin(p.x, 0, p.z, Math.atan2(-p.dz, p.dx))
      supports.beam(0xb1a997, [0, 0, 0], [0, y - 1.1, 0], 1.2, solid, true)
      supports.box(0x928c81, 0, y - 1.76, 0, 2.6, 0.68, 14.8)
      supports.box(0x787874, 0, 0.34, 0, 2.4, 0.68, 2.4)
      for (const e of [-1, 1]) supports.beam(concrete, [0, y - 3.15, 0], [0, y - 1.78, e * 5.4], 0.76)
    }
    // Dashes sit between the actual imported lanes. The western exit gains a third lane.
    for (let s = 3; s < b.axis.length - 4; s += 8) {
      const lines = (p: number, e: number) => {
        const w = b.half(p)
        if (e < 0 && p < 120) return [-w + 3.9, -w + 7.2]
        return [e * (w / 2 + (e > 0 && p < 120 ? 0.5 : 0))]
      }
      for (const e of [-1, 1]) {
        const ends = lines(s + 3, e)
        lines(s, e).forEach((w, j) => {
          const v = ends[j] ?? w
          deck.quad(white, at(s, w - 0.07, 0.068), at(s, w + 0.07, 0.068), at(s + 3, v + 0.07, 0.068), at(s + 3, v - 0.07, 0.068))
        })
        const a = b.half(s) - 0.16, c = b.half(s + 8) - 0.16
        if (s < b.railStart || s + 8 > b.end) continue
        trim.beam(steel, at(s, e * a, 0.84), at(s, e * a, 1.16), 0.095, paint)
        trim.beam(steel, at(s, e * a, 1.16), at(s + 8, e * c, 1.16), 0.09, paint)
        trim.box(0xffbb57, ...at(s, e * (a - 0.18), 0.59), 0.13, 0.17, 0.13, paint)
      }
    }
    const plane = new T.PlaneGeometry(19, 8).rotateX(-Math.PI / 2)
    for (let s = 29; s < b.end - 10; s += 32) {
      const p = b.axis.at(s), yaw = Math.atan2(-p.dz, p.dx)
      trim.origin(p.x, b.profile.y(s), p.z, yaw)
      trim.beam(steel, [0, 0.8, 0], [0, 8, 0], 0.105, paint, true)
      for (const e of [-1, 1]) {
        trim.beam(steel, [0, 7.8, 0], [0, 8.55, e * 3.7], 0.105, paint)
        trim.box(steel, 0, 8.56, e * 4, 0.49, 0.18, 1.4, paint)
        trim.box(0xffebbd, 0, 8.45, e * 4, 0.43, 0.06, 1.28, this.lamps)
        trim.shape(plane, 0xffffff, [0, 0.105, e * 4.5], [1, 1, 1], this.pools,
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan(b.profile.grade(s))))
      }
    }
    this.group.add(deck.mesh(), supports.build(), trim.build(false))
    this.heads = trim.group.children.find((o): o is T.InstancedMesh => o instanceof T.InstancedMesh && o.material === this.lamps)!
  }
  update(x: number, z: number, lamps: number, fine: boolean) {
    const p = this.bridge.axis.at(this.bridge.axis.length / 2), d = Math.hypot(p.x - x, p.z - z)
    this.group.visible = d < 1100
    this.detail.group.visible = d < (fine ? 625 : 420)
    this.lamps.color.setScalar(0.82 + 3.4 * lamps)
    this.pools.opacity = 0.24 * lamps
    this.pools.visible = lamps > 0.01
  }
}
