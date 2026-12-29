import type { Part, Solid } from '../physics/structure.ts'
import { materials, type Substance } from '../physics/materials.ts'

export type P3 = [number, number, number]
export type Curve = (t: number) => P3
export type Sheet = (u: number, v: number) => P3
export type Look = NonNullable<Part['look']>
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const mix3 = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

class Mesh implements Solid {
  vertices: number[] = []
  indices: number[] = []
  /** Four corners in order, so that the face looks along (b-a)×(d-a). */
  quad(a: P3, b: P3, c: P3, d: P3) {
    const n = this.vertices.length / 3
    this.vertices.push(...a, ...b, ...c, ...d)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
}

/** Curved plate. The sheet is its outer face: d/du × d/dv must point outwards. */
export function plate(sheet: Sheet, thickness: number | ((u: number, v: number) => number), nu = 3, nv = 3): Solid {
  const mesh = new Mesh()
  const e = 1e-3
  const normal = (u: number, v: number) =>
    unit(cross(sub(sheet(u + e, v), sheet(u - e, v)), sub(sheet(u, v + e), sheet(u, v - e))))
  const inner = (u: number, v: number): P3 => {
    const p = sheet(u, v), n = normal(u, v), k = typeof thickness === 'number' ? thickness : thickness(u, v)
    // Clamp the inner face so that plates never sink into the ground.
    return [p[0] - n[0] * k, Math.max(0.02, p[1] - n[1] * k), p[2] - n[2] * k]
  }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i / nu, b = (i + 1) / nu, c = j / nv, d = (j + 1) / nv
      mesh.quad(sheet(a, c), sheet(b, c), sheet(b, d), sheet(a, d))
      mesh.quad(inner(a, c), inner(a, d), inner(b, d), inner(b, c))
    }
  for (let i = 0; i < nu; i++) {
    const a = i / nu, b = (i + 1) / nu
    mesh.quad(sheet(a, 0), inner(a, 0), inner(b, 0), sheet(b, 0))
    mesh.quad(sheet(b, 1), inner(b, 1), inner(a, 1), sheet(a, 1))
  }
  for (let j = 0; j < nv; j++) {
    const a = j / nv, b = (j + 1) / nv
    mesh.quad(sheet(0, b), inner(0, b), inner(0, a), sheet(0, a))
    mesh.quad(sheet(1, a), inner(1, a), inner(1, b), sheet(1, b))
  }
  return mesh
}

/** Rectangular section swept along a curve. Width is horizontal, depth is perpendicular to it. */
export function sweep(curve: Curve, size: (t: number) => [number, number], n = 3): Solid {
  const mesh = new Mesh()
  const ring = (t: number): P3[] => {
    const p = curve(t), dir = unit(sub(curve(t + 1e-3), curve(t - 1e-3)))
    const side = unit(Math.abs(dir[1]) > 0.999 ? [0, 0, 1] : cross(dir, [0, 1, 0]))
    const up = cross(side, dir), [w, h] = size(t)
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [
      p[0] + (side[0] * a * w + up[0] * b * h) / 2,
      Math.max(0.02, p[1] + (side[1] * a * w + up[1] * b * h) / 2),
      p[2] + (side[2] * a * w + up[2] * b * h) / 2,
    ])
  }
  const rings = Array.from({ length: n + 1 }, (_, i) => ring(i / n))
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4
      mesh.quad(rings[i][k], rings[i + 1][k], rings[i + 1][m], rings[i][m])
    }
  const [a, b] = [rings[0], rings[n]]
  mesh.quad(a[0], a[1], a[2], a[3])
  mesh.quad(b[0], b[3], b[2], b[1])
  return mesh
}

/** Vertical prism over a convex ring; `top` gives it another ring of the same length at the upper end. */
export function extrude(ring: [number, number][], y0: number, y1: number, top = ring): Solid {
  const mesh = new Mesh(), n = ring.length
  const area = ring.reduce((sum, p, i) => { const q = ring[(i + 1) % n]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)
  const order = (r: [number, number][], y: number) => { const l = r.map(([x, z]): P3 => [x, y, z]); return area > 0 ? l.reverse() : l }
  const low = order(ring, y0), high = order(top, y1)
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; mesh.quad(low[i], low[j], high[j], high[i]) }
  for (const [l, up] of [[high, true], [low, false]] as const) {
    const start = mesh.vertices.length / 3
    mesh.vertices.push(...l.flat())
    for (let i = 1; i + 1 < n; i++) mesh.indices.push(start, start + (up ? i : i + 1), start + (up ? i + 1 : i))
  }
  return mesh
}
/** Several closed shapes drawn as one piece; its collider is the hull of them all. */
export function join(...list: Solid[]): Solid {
  const vertices: number[] = [], indices: number[] = []
  for (const s of list) {
    const start = vertices.length / 3
    for (const v of s.vertices) vertices.push(v)
    for (const i of s.indices) indices.push(start + i)
  }
  return { vertices, indices }
}
/** Box between two corners. */
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  extrude([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1)
export const regular = (x: number, z: number, r: number, n: number, turn = 0) =>
  Array.from({ length: n }, (_, i): [number, number] => [x + r * Math.cos(turn + (i * 2 * Math.PI) / n), z + r * Math.sin(turn + (i * 2 * Math.PI) / n)])

/** Collects parts whose drawn mesh and collision hull come from the same vertices. */
export class Model {
  parts: Part[] = []
  add(kind: Part['kind'], material: Substance, solid: Solid, supports: number[], needed: number, look: Look) {
    if (!solid.vertices.every(Number.isFinite)) throw new Error('Broken geometry in part ' + this.parts.length)
    const id = this.parts.length
    if (supports.some((s) => s >= id)) throw new Error('Supports must precede part ' + id)
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    solid.vertices.forEach((v, i) => {
      low[i % 3] = Math.min(low[i % 3], v)
      high[i % 3] = Math.max(high[i % 3], v)
    })
    const c = low.map((v, i) => (v + high[i]) / 2)
    this.parts.push({
      id, kind, material,
      pos: { x: c[0], y: c[1], z: c[2] },
      size: { x: high[0] - low[0], y: high[1] - low[1], z: high[2] - low[2] },
      face: 0, level: 0, supports, needed,
      hp: materials[material].life, state: 'intact', delay: 0,
      solid: { vertices: solid.vertices.map((v, i) => v - c[i % 3]), indices: solid.indices },
      look: {
        ...look,
        skins: look.skins?.map(({ color, solid, plain }) => ({
          color, plain, solid: { vertices: solid.vertices.map((v, i) => v - c[i % 3]), indices: solid.indices },
        })),
        lines: look.lines?.map(({ a, b, r }) => ({
          a: [a[0] - c[0], a[1] - c[1], a[2] - c[2]], b: [b[0] - c[0], b[1] - c[1], b[2] - c[2]], r,
        })),
      },
    })
    return id
  }
}
/** Polyline of thin bars used for mullions, seams and railings. */
export function bars(curve: Curve, r: number, n = 3) {
  return Array.from({ length: n }, (_, i) => ({ a: curve(i / n), b: curve((i + 1) / n), r }))
}
