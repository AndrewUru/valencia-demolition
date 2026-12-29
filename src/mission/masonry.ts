import type { Solid } from '../physics/structure.ts'
import { join, type P3 } from './solid.ts'

export type XZ = [number, number]
/** Convex face pushed along a vector. It always comes out closed and facing outwards. */
export function slab(face: P3[], d: P3): Solid {
  const n = face.length, far = face.map((p): P3 => [p[0] + d[0], p[1] + d[1], p[2] + d[2]])
  const make = (a: P3[], b: P3[]): Solid => {
    const vertices: number[] = [], indices: number[] = []
    const poly = (l: P3[]) => { const k = vertices.length / 3; vertices.push(...l.flat()); for (let i = 2; i < l.length; i++) indices.push(k, k + i - 1, k + i) }
    poly(a); poly([...b].reverse())
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; poly([a[j], a[i], b[i], b[j]]) }
    return { vertices, indices }
  }
  const s = make(face, far)
  return size(s) > 0 ? s : make([...face].reverse(), [...far].reverse())
}
export function size({ vertices: v, indices }: Solid) {
  let sum = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v.slice(indices[i + k] * 3, indices[i + k] * 3 + 3))
    sum += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  return sum
}
export const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  slab([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [x1 - x0, 0, 0])
/** Square bar between two points of a plane across x, standing out towards `x1`. */
export const bead = (a: [number, number], b: [number, number], r: number, x0: number, x1: number) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [((b[0] - a[0]) / l) * r * 0.4, ((b[1] - a[1]) / l) * r * 0.4], n = [-u[1] * 2.5, u[0] * 2.5]
  const p = (q: [number, number], e: number, o: number): P3 => [x0, q[1] + u[1] * e + n[1] * o / 1, q[0] + u[0] * e + n[0] * o / 1]
  return slab([p(a, -1, -0.5), p(b, 1, -0.5), p(b, 1, 0.5), p(a, -1, 0.5)], [x1 - x0, 0, 0])
}
export const chain = (points: [number, number][], r: number, x0: number, x1: number) => points.slice(1).map((p, i) => bead(points[i], p, r, x0, x1))
export const circle = (z: number, y: number, r: number, n = 12, from = 0, to = 2 * Math.PI) =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = from + ((to - from) * i) / n; return [z + r * Math.cos(a), y + r * Math.sin(a)] })
/** Half of a pointed or round arch, from the springing to the apex: distance from the axis and height. */
export function arch(half: number, spring: number, apex: number, n = 7): [number, number][] {
  const h = Math.max(apex - spring, half), k = (h * h - half * half) / (2 * half), r = half + k, end = Math.acos(k / r)
  return Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((end * i) / n) - k, spring + r * Math.sin((end * i) / n)])
}
/** Masonry between half an arch and a level line, `s` to one side or the other of an axis. */
export const head = (curve: [number, number][], top: number, axis: number, s: number, x0: number, x1: number) =>
  join(...curve.slice(1).map(([w, y], i) => slab([[x0, curve[i][1], axis + s * curve[i][0]], [x0, y, axis + s * w], [x0, top, axis + s * w], [x0, top, axis + s * curve[i][0]]], [x1 - x0, 0, 0])))

/** Stretch of wall seen from outside: along it, out of it and up. */
export class Face {
  readonly l: number
  private u: XZ
  private n: XZ
  private a: XZ
  constructor(a: XZ, b: XZ, inside: XZ) {
    this.a = a
    this.l = Math.hypot(b[0] - a[0], b[1] - a[1])
    this.u = [(b[0] - a[0]) / this.l, (b[1] - a[1]) / this.l]
    this.n = [this.u[1], -this.u[0]]
    if ((inside[0] - a[0]) * this.n[0] + (inside[1] - a[1]) * this.n[1] > 0) this.n = [-this.n[0], -this.n[1]]
  }
  at(t: number, out: number, y: number): P3 { return [this.a[0] + this.u[0] * t + this.n[0] * out, y, this.a[1] + this.u[1] * t + this.n[1] * out] }
  box(t0: number, t1: number, o0: number, o1: number, y0: number, y1: number) {
    const f = this.at(t0, o0, y0), g = this.at(t0, o1, y0)
    return slab([f, this.at(t1, o0, y0), this.at(t1, o0, y1), this.at(t0, o0, y1)], [g[0] - f[0], 0, g[2] - f[2]])
  }
  /** Low wall with half a merlon at each end and whole ones between, with their slits. */
  crest(y0: number, y1: number, y2: number, o0: number, o1: number, pitch: number, from = 0, to = this.l): { solid: Solid; slits: Solid[] } {
    const l = to - from, n = Math.max(1, Math.floor(l / pitch) - 1), step = l / (n + 1), w = step * 0.31
    const spots = Array.from({ length: n }, (_, i) => from + step * (i + 1))
    return {
      solid: join(this.box(from, to, o0, o1, y0, y1), this.box(from, from + w * 0.9, o0, o1, y1, y2), this.box(to - w * 0.9, to, o0, o1, y1, y2), ...spots.map((t) => this.box(t - w, t + w, o0, o1, y1, y2))),
      slits: spots.map((t) => this.box(t - 0.05, t + 0.05, o1 - 0.05, o1 + 0.02, y1 + 0.15, y1 + (y2 - y1) * 0.72)),
    }
  }
}
/** Solid between two quadrilaterals, one above the other. */
export function hexa(low: P3[], top: P3[]): Solid {
  const make = (l: P3[], t: P3[]): Solid => {
    const vertices: number[] = [], indices: number[] = []
    const quad = (...p: P3[]) => { const k = vertices.length / 3; vertices.push(...p.flat()); indices.push(k, k + 1, k + 2, k, k + 2, k + 3) }
    quad(t[0], t[1], t[2], t[3]); quad(l[3], l[2], l[1], l[0])
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(l[i], l[j], t[j], t[i]) }
    return { vertices, indices }
  }
  const s = make(low, top)
  return size(s) > 0 ? s : make([...low].reverse(), [...top].reverse())
}
