import type { Part, Solid } from '../physics/structure.ts'
import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { extrude, join, Model, regular, type Look, type P3 } from './solid.ts'

/**
 * Torres de Serrans, measured on the photogrammetric plan and elevations of the
 * restoration (Mileto and Cervera, Loggia 14-15, 2003). The scale comes from the
 * enclosure in OpenStreetMap and agrees within 3 % with the PNOA orthophoto and
 * with the published height of 33 m, reached by the caps of the stair turrets.
 * Hidden thicknesses, the vaults and the carving are simplified.
 */
export const SERRANS = { height: 33.6, merlons: 31, width: 38.6, depth: 21.1, gate: 27.2, moat: 4.4 } as const
/** Local +x looks at the river, +z to the east. The origin lies at the foot of the towers. */
export const serransFrame: Frame = facing([-3083.56, -648.4], [-3080.06, -639.03])

type XZ = [number, number]
type Skin = NonNullable<Look['skins']>[number]
const stone = 0xd2c3ac, grey = 0xc9bba6, shade = 0xa6967c, carved = 0xdccfb4, warm = 0xcdb48a, pale = 0xcbbb9c, trim = 0xa8967a, vault = 0xb09a76, dark = 0x2b2520, wood = 0x5d4630

// Plan of a tower, for the eastern one; the western is its mirror image.
const ZI = 5.95, ZO = 19.3, CUT = 3.92, BACK = -16.1, MID = (ZI + ZO) / 2, ROOM = 3.75
/** How far the galleries stand out. */
const OUT = 1.35
/** Front of the gate, and end of the body that stands behind it. */
const GATE = -9.5, REAR = -21.1
const FLOOR = 9.25, BAND = 10.2, WALK = 21.2, STRING = 26.2, ROOF = 28.9, CRENEL = 29.9

/** Convex face pushed along a vector. It always comes out closed and facing outwards. */
function slab(face: P3[], d: P3): Solid {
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
function size({ vertices: v, indices }: Solid) {
  let sum = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v.slice(indices[i + k] * 3, indices[i + k] * 3 + 3))
    sum += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  return sum
}
const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  slab([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [x1 - x0, 0, 0])
/** Square bar between two points of a plane across x, standing out towards `x1`. */
const bead = (a: [number, number], b: [number, number], r: number, x0: number, x1: number) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [((b[0] - a[0]) / l) * r * 0.4, ((b[1] - a[1]) / l) * r * 0.4], n = [-u[1] * 2.5, u[0] * 2.5]
  const p = (q: [number, number], e: number, o: number): P3 => [x0, q[1] + u[1] * e + n[1] * o / 1, q[0] + u[0] * e + n[0] * o / 1]
  return slab([p(a, -1, -0.5), p(b, 1, -0.5), p(b, 1, 0.5), p(a, -1, 0.5)], [x1 - x0, 0, 0])
}
const chain = (points: [number, number][], r: number, x0: number, x1: number) => points.slice(1).map((p, i) => bead(points[i], p, r, x0, x1))
const circle = (z: number, y: number, r: number, n = 12, from = 0, to = 2 * Math.PI) =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = from + ((to - from) * i) / n; return [z + r * Math.cos(a), y + r * Math.sin(a)] })
/** Half of a pointed or round arch, from the springing to the apex: distance from the axis and height. */
function arch(half: number, spring: number, apex: number, n = 7): [number, number][] {
  const h = Math.max(apex - spring, half), k = (h * h - half * half) / (2 * half), r = half + k, end = Math.acos(k / r)
  return Array.from({ length: n + 1 }, (_, i) => [r * Math.cos((end * i) / n) - k, spring + r * Math.sin((end * i) / n)])
}
/** Masonry between half an arch and a level line, `s` to one side or the other of an axis. */
const head = (curve: [number, number][], top: number, axis: number, s: number, x0: number, x1: number) =>
  join(...curve.slice(1).map(([w, y], i) => slab([[x0, curve[i][1], axis + s * curve[i][0]], [x0, y, axis + s * w], [x0, top, axis + s * w], [x0, top, axis + s * curve[i][0]]], [x1 - x0, 0, 0])))

/** Stretch of wall seen from outside: along it, out of it and up. */
class Face {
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
const plain = (color: number, ...solids: Solid[]): Skin => ({ color, plain: true, solid: join(...solids) })
/** Carved string: a moulding with little heads below, as on the drawings. */
const string = (f: Face, y: number, from = 0, to = f.l): Skin => {
  const n = Math.round((to - from) / 0.8)
  return plain(trim, f.box(from, to, -0.05, 0.3, y - 0.1, y + 0.1), f.box(from, to, -0.05, 0.16, y - 0.36, y - 0.1),
    ...Array.from({ length: n }, (_, i) => { const t = from + ((i + 0.5) * (to - from)) / n; return f.box(t - 0.13, t + 0.13, 0.1, 0.27, y - 0.34, y - 0.1) }))
}
/** Stepped corbel under the gallery. */
const corbel = (f: Face, t: number, d: number, w = 0.27): Solid => join(
  ...Array.from({ length: 5 }, (_, i) => f.box(t - w, t + w, -0.1, 0.22 + ((d - 0.22) * i) / 4.4, 17.65 + i * 0.42, 18.11 + i * 0.42)),
  f.box(t - w * 1.5, t + w * 1.5, -0.1, d + 0.06, 19.7, 19.92))

export function generateSerrans(): Part[] {
  const m = new Model()
  const add = (kind: Part['kind'], solid: Solid, supports: number[], needed: number, color: number, skins: Skin[] = []) =>
    m.add(kind, 'concrete', solid, supports, needed, { color, ashlar: true, skins })
  const D = OUT
  const mids: Record<string, number[]> = {}
  const feet: Record<string, number[]> = {}

  for (const s of [-1, 1]) {
    const p = (x: number, z: number): XZ => [x, s * z], c: XZ = p(-8, MID)
    // Outer and inner outline, from the back of the outer side round to the back of the inner one.
    const outer = (o: number): XZ[] => {
      const k = o * 0.414
      return [p(BACK, ZO + o), p(-10, ZO + o), p(-CUT + k, ZO + o), p(o, ZO - CUT + k), p(o, ZI + CUT - k), p(-CUT + k, ZI - o), p(GATE, ZI - o), p(BACK, ZI - o)]
    }
    const inner: XZ[] = [p(BACK, MID + ROOM), p(-10, MID + ROOM), p(-4.9, MID + ROOM), p(-2.75, MID + 1.6), p(-2.75, MID - 1.6), p(-4.9, MID - ROOM), p(GATE, MID - ROOM), p(BACK, MID - ROOM)]
    const levels = [0.02, 5.1, BAND, 15.1, WALK, STRING, ROOF]
    const rows: number[][] = []
    levels.slice(1).forEach((y1, i) => {
      const y0 = levels[i], line = outer(i === 5 ? -0.12 : i === 4 ? -0.06 : 0), below = rows[i - 1]
      rows.push(line.slice(1).map((b, k) => {
        const a = line[k], f = new Face(a, b, c), skins: Skin[] = [], hidden = k === 6 && i < 4
        if (!hidden) {
          if (i === 0) skins.push({ color: grey, solid: f.box(0, f.l, -0.05, 0.13, 0.02, 1.3) }, plain(trim, f.box(0, f.l, -0.05, 0.2, 1.3, 1.45)))
          if (i === 1) skins.push(string(f, BAND))
          if (i === 4) skins.push(plain(trim, f.box(0, f.l, -0.05, 0.1, STRING - 0.12, STRING)))
          // Arrow slits, one on each side of the front and two along the flanks.
          if (k > 0 && k < 6 && (i === 0 || i === 1)) {
            const y = i ? 9 : 1.75
            skins.push(plain(dark, f.box(f.l / 2 - 0.06, f.l / 2 + 0.06, -0.05, 0.03, y, y + 0.8)))
          }
        }
        // Doors from the stairs to the rooms and to the walk behind the gate.
        if (k === 6 && i === 4) skins.push(plain(dark, f.box(1.1, 2, -0.05, 0.03, 21.3, 23.2)))
        const ring = [a, b, inner[k + 1], inner[k]], near = below ? [below[k], ...(k ? [below[k - 1]] : []), ...(k < 6 ? [below[k + 1]] : [])] : []
        return add(i ? 'pier' : 'column', extrude(ring, y0, y1 - 0.01), near, near.length > 2 ? 2 : near.length ? 1 : 0, i > 3 ? stone : i ? stone : grey, skins)
      }))
    })

    // Rooms: closed below, open to the city through pointed arches on the two upper floors.
    const deck = (y0: number, y1: number, held: number[]) => add('floor', extrude([inner[0], inner[2], inner[3], inner[4], inner[5], inner[7]], y0, y1), held, Math.ceil(held.length / 2), vault)
    const axis = s * MID
    const doorAt = s > 0 ? s * 10.2 : s * 12.2, low: Skin[] = s > 0
      ? [plain(trim, ...[-1, 1].map((e) => head(arch(0.95, 2.6, 3.9, 5), 4.15, doorAt, e, BACK - 0.12, BACK)), block(BACK - 0.12, BACK, 0.7, 2.6, doorAt - 1.15, doorAt - 0.8), block(BACK - 0.12, BACK, 0.7, 2.6, doorAt + 0.8, doorAt + 1.15)),
        plain(wood, block(BACK - 0.05, BACK, 0.7, 3, doorAt - 0.8, doorAt + 0.8), block(BACK - 0.05, BACK, 3, 3.6, doorAt - 0.45, doorAt + 0.45)),
        plain(trim, block(BACK - 0.06, BACK, 4.1, 7, 12.2, 12.95)), plain(dark, block(BACK - 0.09, BACK, 4.4, 6.7, 12.43, 12.72)),
        plain(trim, block(BACK - 1.4, BACK, 0.02, 0.35, doorAt - 1.2, doorAt + 1.2), block(BACK - 0.8, BACK, 0.35, 0.7, doorAt - 1.2, doorAt + 1.2))]
      : [plain(trim, block(BACK - 0.08, BACK, 0.5, 3.9, doorAt - 1.1, doorAt + 1.1)), plain(wood, block(BACK - 0.12, BACK, 0.5, 3.5, doorAt - 0.75, doorAt + 0.75)), plain(trim, block(BACK - 0.8, BACK, 0.02, 0.5, doorAt - 1.1, doorAt + 1.1))]
    // The ends of the flanks show the same warm stone as the wall between them.
    const flank = (y0: number, y1: number, e: number): Skin => ({ color: warm, solid: block(BACK - 0.03, BACK + 0.02, y0, y1, axis + e * ROOM, axis + e * 6.67) })
    const base = [-1, 1].map((e) => add('column', block(BACK, BACK + 1.3, 0.02, 5.1, axis, axis + e * ROOM), [], 0, warm, [flank(0.02, 5.1, e), ...(e === -s ? low : [])]))
    const sill = [-1, 1].map((e, i) => add('pier', block(BACK, BACK + 1.3, 5.11, FLOOR, axis, axis + e * ROOM), [base[i], rows[0][e * s > 0 ? 0 : 6]], 1, warm, [flank(5.11, FLOOR, e), plain(trim, block(BACK - 0.28, BACK, FLOOR - 0.14, FLOOR + 0.06, axis, axis + e * 6.67), block(BACK - 0.15, BACK, FLOOR - 0.4, FLOOR - 0.14, axis, axis + e * 6.67))]))
    deck(8.6, FLOOR, [rows[1][0], rows[1][2], rows[1][4], rows[1][6], ...sill])
    for (const [k, y0, spring, apex, top] of [[0, FLOOR, 13.7, 18.7, 20.1], [1, 20.8, 23.1, 28.4, ROOF]] as const) {
      const curve = arch(3.72, spring, apex), wide = arch(ROOM, spring + 0.1, apex + 0.35), row = rows[k ? 4 : 3]
      const walls = (e: number) => (e * s > 0 ? [row[0], row[1]] : [row[6], row[5]])
      const front = [-1, 1].map((e) => add('roof', head(curve, k ? ROOF : 20.8, axis, e, BACK, BACK + 1.3), [walls(e)[0], rows[k ? 3 : 2][e * s > 0 ? 0 : 6]], 1, warm, [
        plain(trim, ...curve.slice(1).map(([w, y], i) => slab([[BACK - 0.14, curve[i][1], axis + e * curve[i][0]], [BACK - 0.14, y, axis + e * w], [BACK - 0.14, y + 0.3, axis + e * (w + (i < 6 ? 0.2 : 0))], [BACK - 0.14, curve[i][1] + (i ? 0.3 : 0), axis + e * (curve[i][0] + 0.3)]], [0.16, 0, 0]))),
        // The end of the flank belongs to the same front.
        { color: warm, solid: block(BACK - 0.03, BACK + 0.02, y0, k ? ROOF : 20.8, axis + e * 3.72, axis + e * (k ? 6.55 : 6.66)) },
      ]))
      const ribs = (x: number, e: number) => plain(pale, ...wide.slice(1).map(([w, y], i) => slab([[x - 0.16, wide[i][1] - 0.02, axis + e * wide[i][0]], [x - 0.16, y - 0.02, axis + e * w], [x - 0.16, y - 0.3, axis + e * Math.max(0, w - 0.12)], [x - 0.16, wide[i][1] - 0.22, axis + e * (wide[i][0] - 0.25)]], [0.32, 0, 0])))
      const shells = [-1, 1].flatMap((e) => [[BACK + 1.3, -10], [-10, -5]].map(([x0, x1], i) =>
        add('roof', head(wide, top, axis, e, x0, x1), walls(e), 1, vault, [ribs(x1, e), ...(i ? apse(s, e, wide[wide.length - 1][1], spring) : [])])))
      add('floor', extrude([...(k ? [] : [inner[0]]), ...(k ? [p(BACK + 1.3, MID + ROOM)] : []), inner[2], inner[3], inner[4], inner[5], ...(k ? [p(BACK + 1.3, MID - ROOM)] : [inner[7]])], k ? ROOF - 0.02 : 20.1, k ? ROOF + 0.3 : 20.8), [...shells, row[2], row[4]], 3, vault,
        k ? [] : [plain(trim, block(BACK - 0.1, BACK, 20.68, 20.82, axis - 3.72, axis + 3.72))])
      if (k) {
        const line = outer(-0.12), crowns: [number, XZ, XZ, number[]][] = [
          [0, line[0], line[2], [row[0], row[1]]], [1, line[2], line[3], [row[2]]], [2, line[3], line[4], [row[3]]], [3, line[4], line[5], [row[4]]], [4, line[5], line[7], [row[5], row[6]]], [5, line[7], line[0], front]]
        const last = rows[5]
        for (const [i, a, b, held] of crowns) {
          const g = new Face(a, b, c), { solid, slits } = g.crest(ROOF, CRENEL, SERRANS.merlons, -0.6, 0, 2.35)
          add('parapet', solid, i === 5 ? held : [[0, 1], [2], [3], [4], [5, 6]][i].map((n) => last[n]), 1, stone, [plain(dark, ...slits)])
        }
        // Domed cap of the spiral stair, with a flag on the eastern tower and a vane on the western.
        const around = (r: number) => regular(-11, s * 7.85, r, 12), tier = (r: number, y0: number, y1: number, r1 = r) => extrude(around(r), y0, y1, around(r1))
        const mast: Skin[] = s > 0
          ? [plain(0xd9d9d4, block(-11.05, -10.95, 33.5, 41, s * 7.85 - 0.05, s * 7.85 + 0.05)), ...senyera(s * 7.85)]
          : [plain(0x3b3a38, block(-11.03, -10.97, 33.5, 36.3, s * 7.85 - 0.03, s * 7.85 + 0.03), block(-11.03, -10.97, 35.5, 35.57, s * 7.85 - 0.45, s * 7.85 + 0.45))]
        add('parapet', join(tier(1.2, ROOF, 32), tier(1.32, 32, 32.18), tier(1.16, 32.18, 32.7, 1.05), tier(1.05, 32.7, 33.15, 0.75), tier(0.75, 33.15, 33.45, 0.3), tier(0.3, 33.45, SERRANS.height, 0.1)), [last[6], last[5]], 1, pale, mast)
      }
    }
    mids[s] = rows[3]
    feet[s] = rows[1]

    // Gallery on corbels and depressed arches, round the front and part of the flanks.
    const line = outer(D), wall = outer(0)
    line[0] = p(BACK + 1.6, ZO + D)
    line[5] = p(-CUT + D * 0.414, ZI - D)
    const start = p(BACK + 1.6, ZO), runs: [XZ, XZ, XZ, XZ, number, number[]][] = [
      [start, wall[2], line[0], line[2], 3, [rows[3][0], rows[3][1]]],
      [wall[2], wall[3], line[2], line[3], 2, [rows[3][2]]], [wall[3], wall[4], line[3], line[4], 2, [rows[3][3]]], [wall[4], wall[5], line[4], line[5], 2, [rows[3][4]]],
      [wall[5], wall[6], line[5], p(GATE + D, ZI - D), 2, [rows[3][5]]],
    ]
    runs.forEach(([a, b, u, v, bays, held], i) => gallery(add, a, b, u, v, bays, held, c, i === 0 ? 1.5 : 0, i === 4))
  }

  // Gate between the towers.
  const jambs = [-1, 1].map((e) => add('column', block(GATE - 1.8, GATE, 0.02, 4, e * 2.35, e * ZI), [], 0, grey, [
    plain(trim, block(GATE - 0.35, GATE + 0.05, 0.02, 4, e * 2.1, e * 2.36)),
    // Leaves of the gate, always open.
    plain(wood, block(GATE - 3.9, GATE - 1.82, 0.05, 5.6, e * 2.4, e * 2.55)),
    ...(e < 0 ? [plain(0xd8d3c6, block(GATE, GATE + 0.08, 2.5, 3.9, -4.5, -3.75))] : []),
  ]))
  const round = arch(2.35, 4, 6.4), fan: Solid[] = [], lines: Solid[] = []
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI, b = ((i + 1) / 24) * Math.PI, q = (t: number, r: number): P3 => [GATE, 4 + r * Math.sin(t), -r * Math.cos(t)]
    fan.push(slab([q(a, 2.35), q(b, 2.35), q(b, 4.55), q(a, 4.55)], [0.03, 0, 0]))
  }
  for (let i = 0; i <= 44; i++) { const a = (i / 44) * Math.PI, z = -Math.cos(a), y = Math.sin(a); lines.push(bead([z * 2.36, 4 + y * 2.36], [z * 4.54, 4 + y * 4.54], 0.035, GATE, GATE + 0.04)) }
  const heads = [-1, 1].map((e, i) => add('roof', head(round, BAND - 0.4, 0, e, GATE - 1.8, GATE), [jambs[i]], 1, grey, i ? [plain(0xd0c4ae, ...fan), plain(0xa89b85, ...lines), plain(trim, ...[-1, 1].flatMap((k) => arch(2.23, 4, 6.28).slice(1).map((p, j, l) => bead([k * (j ? l[j - 1][0] : 2.23), j ? l[j - 1][1] : 4], [k * p[0], p[1]], 0.26, GATE - 0.35, GATE + 0.05))))] : []))
  const sides = [-1, 1].map((e, i) => add('pier', block(GATE - 1.8, GATE, 4, BAND - 0.4, e * 2.35, e * ZI), [jambs[i]], 1, grey))
  const front = new Face([GATE, -ZI], [GATE, ZI], [-30, 0])
  const arms = plain(trim, ...[-2.85, 2.85].flatMap((z) => [
    slab([[GATE, 9.65, z - 0.42], [GATE, 9.65, z + 0.42], [GATE, 9.05, z + 0.4], [GATE, 8.75, z], [GATE, 9.05, z - 0.4]], [0.16, 0, 0]),
    ...[-1, 1].map((e) => slab([[GATE, 9.7, z + e * 0.45], [GATE, 9.55, z + e * 0.8], [GATE, 8.8, z + e * 0.62], [GATE, 8.95, z + e * 0.42]], [0.1, 0, 0]))]),
  slab([[GATE, 9.95, 0], [GATE, 9.4, 0.52], [GATE, 8.85, 0], [GATE, 9.4, -0.52]], [0.18, 0, 0]))
  const lintel = add('floor', block(GATE - 1.8, GATE, BAND - 0.39, BAND, -ZI, ZI), [...heads, ...sides], 2, grey, [string(front, BAND), arms])
  // Blind tracery: eleven bays of a metre on the recessed wall above the gate.
  const cols: [number, number, number[]][] = [[-ZI, -1.5, [0, 1, 2, 3]], [-1.5, 1.5, [4, 5, 6]], [1.5, ZI, [7, 8, 9, 10]]], back = GATE - 0.25
  let below = cols.map(([z0, z1, bays]) => add('pier', block(GATE - 1.8, back, BAND + 0.01, 13.4, z0, z1), [lintel], 1, stone, [{ color: shade, solid: block(back, back + 0.01, BAND + 0.01, 13.4, z0, z1) }, plain(carved,
    ...bays.flatMap((i) => [bead([i - 5.5, 10.3], [i - 5.5, 13.4], 0.13, back, back + 0.2), ...(i === 10 ? [bead([5.5, 10.3], [5.5, 13.4], 0.13, back, back + 0.2)] : []),
      ...(i > 3 && i < 7 ? chain([[i - 5.33, 10.3], [i - 5.33, 12.9], [i - 5.2, 13.12], [i - 4.8, 13.12], [i - 4.67, 12.9], [i - 4.67, 10.3]], 0.07, back, back + 0.1) : [])]))]))
  below = cols.map(([z0, z1, bays], k) => add('pier', block(GATE - 1.8, back, 13.41, 16.9, z0, z1), [below[k]], 1, stone, [{ color: shade, solid: block(back, back + 0.01, 13.41, 16.9, z0, z1) }, plain(carved, ...bays.flatMap((i) => tracery(i - 5, 13.4, back)),
    ...(k === 1 ? [] : [spire(k ? 5.75 : -5.75, back)]))]))
  below = cols.map(([z0, z1], k) => add('pier', block(GATE - 1.8, GATE, 16.91, WALK, z0, z1), k === 1 ? [below[k]] : [below[k], mids[k ? '1' : '-1'][5]], 1, pale, k === 1 ? [string(front, 16.95)] : []))
  gallery(add, [GATE, -ZI + D], [GATE, ZI - D], [GATE + D, -ZI + D], [GATE + D, ZI - D], 3, below, [-30, 0], 0, false)
  // Wall between the upper bodies, with its little arcade, a door and the stairs behind.
  const X0 = -10.9, X1 = GATE - 0.1
  const uppers = [-1, 1].map((e, i) => add('pier', block(X0, X1, WALK, 25.1, e * 0.48, e * (ZI + 0.03)), [below[i * 2], mids[String(e)][5]], 1, stone))
  const over = add('roof', join(...[-1, 1].map((e) => head(arch(0.48, 23.2, 23.8, 5), 25.1, 0, e, X0, X1))), uppers, 2, stone)
  const upper = new Face([X1, -ZI], [X1, ZI], [-30, 0])
  const frieze = plain(trim, upper.box(0, upper.l, -0.05, 0.22, 25, 25.16), ...Array.from({ length: 24 }, (_, i) => {
    const t = ((i + 0.5) * upper.l) / 24
    return join(upper.box(t - 0.06, t + 0.06, -0.05, 0.16, 24.45, 24.7), upper.box(t - 0.25, t + 0.25, -0.05, 0.16, 24.82, 25))
  }))
  const { solid: crest, slits } = upper.crest(25.11, 26.05, SERRANS.gate, -0.7, 0, 1.98)
  add('parapet', crest, [...uppers, over], 2, pale, [frieze, plain(dark, ...slits)])

  // Body towards the city: passage below, vaulted hall open through an arch above it.
  const S = REAR + 1.3, half = 5.05
  const flanks = [-1, 1].map((e) => [[0.02, 4.5], [4.51, FLOOR], [FLOOR + 0.01, 13.3], [13.31, 19.1]].reduce<number[]>((l, [y0, y1], i) =>
    [...l, add(i ? 'pier' : 'column', block(REAR, BACK - 0.02, y0, y1, e * 3.85, e * half), l.length ? [l[i - 1]] : [], l.length ? 1 : 0, warm,
      i === 2 ? [plain(trim, block(-19.1, -17, FLOOR, 12.9, e * half, e * (half + 0.08))), plain(dark, block(-18.8, -17.3, FLOOR, 12.5, e * half, e * (half + 0.12)))] : [])], []))
  const gateS = arch(2.53, 4.5, 7.03), ring: Solid[] = []
  for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI, z = -Math.cos(a), y = Math.sin(a); ring.push(bead([z * 2.54, 4.5 + y * 2.54], [z * 3.7, 4.5 + y * 3.7], 0.035, REAR - 0.04, REAR)) }
  const piers = [-1, 1].map((e) => add('column', block(REAR, S, 0.02, 4.5, e * 2.53, e * 3.84), [], 0, warm))
  const lows = [-1, 1].map((e, i) => add('roof', join(head(gateS, FLOOR, 0, e, REAR, S), block(REAR, S, 4.5, FLOOR, e * 2.53, e * 3.84)), [piers[i], flanks[i][1]], 1, warm, [
    ...(i ? [plain(0x8f7c5c, ...ring)] : []), plain(trim, block(REAR - 0.28, REAR, FLOOR - 0.14, FLOOR + 0.06, 0, e * (half + 0.2)), block(REAR - 0.15, REAR, FLOOR - 0.4, FLOOR - 0.14, 0, e * (half + 0.1)))]))
  // The floor of the hall leaves the well over the passage open.
  add('floor', block(S, BACK, 8.6, FLOOR, -3.84, 3.84), [flanks[0][1], flanks[1][1], ...lows], 2, vault)
  for (const e of [-1, 1]) add('floor', block(BACK + 0.01, GATE - 1.81, 8.6, FLOOR, e * 2.95, e * ZI), [feet[e][6]], 1, vault)
  const hallArch = arch(3.35, 13.3, 17.8), hallVault = arch(3.84, 13.3, 18.2)
  const bigs = [-1, 1].map((e, i) => add('roof', join(head(hallArch, 19.1, 0, e, REAR, S), block(REAR, S, FLOOR + 0.02, 19.1, e * 3.35, e * 3.84)), [flanks[i][2], lows[i]], 1, warm, [
    plain(trim, ...hallArch.slice(1).map(([w, y], k) => slab([[REAR - 0.12, hallArch[k][1], e * hallArch[k][0]], [REAR - 0.12, y, e * w], [REAR - 0.12, y + 0.28, e * (w + (k < 6 ? 0.18 : 0))], [REAR - 0.12, hallArch[k][1] + (k ? 0.28 : 0), e * (hallArch[k][0] + 0.28)]], [0.14, 0, 0])))]))
  const cover = [-1, 1].flatMap((e, i) => [
    add('roof', head(hallVault, 19.1, 0, e, S, BACK), [flanks[i][3]], 1, vault),
    add('roof', join(head(hallVault, 19.1, 0, e, BACK + 0.01, GATE - 1.82), block(BACK + 0.01, GATE - 1.82, 13.3, 19.1, e * 3.84, e * (ZI - 0.01))), [mids[String(e)][6], below[i * 2]], 1, vault)])
  const terrace = [
    add('floor', block(REAR - 0.15, BACK, 19.11, 19.55, -half - 0.1, half + 0.1), [...bigs, flanks[0][3], flanks[1][3]], 2, warm, [gargoyle(REAR, 18.7, -4.2), gargoyle(REAR, 18.7, 4.2)]),
    add('floor', block(BACK + 0.01, GATE - 1.8, 19.11, 19.55, -ZI, ZI), cover, 2, warm),
  ]
  // Double stair from the terrace to the wall walk and the upper rooms.
  const landing = add('sill', block(X0 - 1.3, X0 - 0.01, 19.56, 21.4, -0.75, 0.75), [terrace[1]], 1, pale, [plain(pale, ...[0, 1, 2, 3].map((i) => block(X0 - 1.65 - i * 0.3, X0 - 1.3, 19.56, 21.05 - i * 0.38, -0.6, 0.6)))])
  for (const e of [-1, 1]) add('sill', join(...Array.from({ length: 13 }, (_, i) => block(X0 - 1.3, X0 - 0.01, 20.6 + i * 0.31, 21.72 + i * 0.31, e * (0.76 + i * 0.395), e * (0.76 + (i + 1) * 0.395)))), [landing, uppers[e < 0 ? 0 : 1]], 1, pale,
    [plain(0x55524c, slab([[X0 - 1.25, 22.55, e * 0.8], [X0 - 1.25, 26.35, e * 5.8], [X0 - 1.25, 26.42, e * 5.8], [X0 - 1.25, 22.62, e * 0.8]], [0.05, 0, 0]), ...[0, 1, 2, 3, 4].map((i) => block(X0 - 1.25, X0 - 1.2, 21.5 + i * 0.93, 22.6 + i * 0.93, e * (0.9 + i * 1.2), e * (0.95 + i * 1.2))))])

  // Great stair to the first floor, along the western tower.
  const E = BACK - 0.35, W = -20, foot = -25.6, end = -8.2, up = (z: number) => (Math.min(end, z) - foot) / (end - foot) * FLOOR
  const under = (z: number) => z < -14.4 ? 0.02 : z < -9.9 ? 3.6 + 3.1 * Math.sqrt(Math.max(0, 1 - ((z + 9.9) / 4.5) ** 2)) : 5.6 + 2.9 * Math.sqrt(Math.max(0, 1 - ((z + 5.1) / 4.85) ** 2))
  const pillar = add('column', block(W, E, 0.02, 5.7, -10.25, -9.45), [], 0, pale)
  const joints = [foot, -22.8, -20, -17.2, -14.4, -12.1, -9.86, -7.4, -5.12]
  let prior = -1
  joints.slice(1).forEach((z1, i) => {
    const z0 = joints[i], hung = z0 >= -14.41, cut = Array.from({ length: 5 }, (_, k) => z0 + ((z1 - z0) * k) / 4)
    const treads: Solid[] = []
    const n = Math.max(1, Math.round((up(z1) - up(z0)) / 0.25))
    if (z0 < end) for (let k = 0; k < n; k++) { const t0 = z0 + ((Math.min(end, z1) - z0) * k) / n, t1 = z0 + ((Math.min(end, z1) - z0) * (k + 1)) / n; treads.push(block(W + 0.3, E, Math.max(0.02, up(t0) - 0.1), up(t1), t0, t1)) }
    const post = (z: number) => block(W - 0.06, W + 0.36, Math.max(0.02, up(z) - 0.2), up(z) + 1.35, z - 0.2, z + 0.2)
    const body = join(...cut.slice(1).map((b, k) => { const a = cut[k], lo = hung ? [Math.min(under(a + 0.001), up(a) - 0.3), Math.min(under(b - 0.001), up(b) - 0.3)] : [0.02, 0.02]; return slab([[W, lo[0], a], [W, lo[1], b], [W, Math.max(0.1, up(b) - 0.05), b], [W, Math.max(0.1, up(a) - 0.05), a]], [E - W, 0, 0]) }))
    prior = add(hung ? 'floor' : 'sill', body, hung ? [prior, pillar] : [], hung ? 1 : 0, pale, [{ color: pale, solid: join(...treads, block(W + 0.3, E, 0.02, 0.06, z0, z0 + 0.05)) },
      { color: warm, solid: slab([[W, up(z0) - 0.1 > 0.02 ? up(z0) - 0.1 : 0.02, z0], [W, up(z1) - 0.1, z1], [W, up(z1) + 1.05, z1], [W, up(z0) + 1.05, z0]], [0.3, 0, 0]) }, ...(i % 2 ? [] : [plain(trim, post(z0 + 0.2))])])
  })
  // One course of wall in two is crushed when it fails, so that the towers come down; also the feet of the middle body.
  const crushed = [[0, 4.6], [10, 15], [21, 25.5]]
  for (const p of m.parts)
    p.crumbles = p.kind === 'sill' ? p.id % 2 > 0 : (p.kind === 'pier' || p.kind === 'column') && (crushed.some(([a, b]) => p.pos.y > a && p.pos.y < b) || (Math.abs(p.pos.z) < ZI && p.pos.y < FLOOR))
  return m.parts
}

type Add = (kind: Part['kind'], solid: Solid, supports: number[], needed: number, color: number, skins?: Skin[]) => number
/** One side of the gallery: from the wall `a`-`b` out to `u`-`v`, on `bays` arches. */
function gallery(add: Add, a: XZ, b: XZ, u: XZ, v: XZ, bays: number, held: number[], inside: XZ, box: number, inner: boolean) {
  const out = new Face(u, v, inside), wall = new Face(a, b, inside), d = OUT
  const lerp = (p: XZ, q: XZ, t: number): XZ => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  const s0 = box / out.l, slices: Solid[] = [], rims: Solid[] = [], corbels: Solid[] = []
  const lay = (t0: number, t1: number, y0: number, y1: number) => {
    // Quadrilateral on plan between the wall and the outer face, with a sloping underside.
    const p = [lerp(a, b, t0), lerp(a, b, t1), lerp(u, v, t1), lerp(u, v, t0)], low = [y0, y1, y1, y0]
    const ring = p.map(([x, z], i): P3 => [x, low[i], z]), top = p.map(([x, z]): P3 => [x, 21.2, z])
    slices.push(hexa(ring, top))
  }
  if (box) lay(0, s0, 19.9, 19.9)
  for (let i = 0; i < bays; i++) {
    const t0 = s0 + ((1 - s0) * i) / bays, t1 = s0 + ((1 - s0) * (i + 1)) / bays, N = 8, y = (k: number) => 19.92 + 0.93 * Math.sqrt(Math.max(0, 1 - ((2 * k) / N - 1) ** 2))
    for (let k = 0; k < N; k++) {
      const p = t0 + ((t1 - t0) * k) / N, q = t0 + ((t1 - t0) * (k + 1)) / N
      lay(p, q, y(k), y(k + 1))
      const e = [p, q, q, p].map((t, j): P3 => out.at(t * out.l, 0, [y(k), y(k + 1), y(k + 1) + 0.28, y(k) + 0.28][j])), o = out.at(0, 0.05, 0), z = out.at(0, 0, 0)
      rims.push(slab(e, [o[0] - z[0], 0, o[2] - z[2]]))
    }
    // The first corbel of the next side covers the corner.
    corbels.push(corbel(wall, i || box ? t0 * wall.l : 0, d))
  }
  if (inner) corbels.push(corbel(wall, wall.l - 0.2, d))
  if (box) corbels.push(...[0, 1, 2, 3, 4].map((i) => wall.box(0.75 - 0.18 - i * 0.14, 0.75 + 0.18 + i * 0.14, -0.1, 0.35 + i * 0.25, 17.4 + i * 0.5, 17.9 + i * 0.5)))
  const { solid, slits } = out.crest(21.2, 21.75, 22.7, -0.45, 0, 1.65)
  add('balcony', join(...slices, solid), held, 1, stoneOf(inner), [
    { color: 0xcfc0a7, solid: join(...corbels) }, plain(pale, ...rims), plain(dark, ...slits),
    ...(box ? [{ color: stoneOf(false), solid: slab([out.at(0, 0, 19.9), out.at(0, -1.3, 19.9), out.at(0, -1.3, 22.7), out.at(0, 0, 22.7)], minus(out.at(0.45, 0, 0), out.at(0, 0, 0))) }] : [])])
}
const stoneOf = (inner: boolean) => (inner ? 0xcbbca4 : stone)
const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** Solid between two quadrilaterals, one above the other. */
function hexa(low: P3[], top: P3[]): Solid {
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

/** One bay of the tracery, drawn from the survey: arches, quatrefoils, crossed ogees and open circles. */
function tracery(z: number, y: number, x: number): Solid[] {
  const thick = 0.1, a = x, b = x + 0.17, fine = x + 0.11, out: Solid[] = []
  for (const e of [-1, 1]) {
    // Ogees that cross on the axis and end on the other side.
    out.push(...chain(Array.from({ length: 9 }, (_, i): [number, number] => [z - e * 0.5 * Math.cos((i / 8) * Math.PI), y + 1.78 * (i / 8)]), thick, a, b))
    // Cusps of the lowest arch, leaves on the edges and the two lobes above.
    out.push(...chain(circle(z + e * 0.29, y + 0.02, 0.14, 5, 0, Math.PI), 0.05, a, fine))
    out.push(...chain(circle(z + e * 0.2, y + 1.52, 0.15, 8), 0.05, a, fine))
    out.push(...chain([[z + e * 0.14, y + 2.95], [z + e * 0.26, y + 2.72], [z + e * 0.27, y + 2.5], [z + e * 0.1, y + 2.36], [z + e * 0.24, y + 2.2], [z + e * 0.2, y + 2.02]], 0.05, a, fine))
    out.push(block(a, b, y + 2.28, y + 2.41, z + e * 0.06, z + e * 0.19), block(a, b + 0.04, y + 2.78, y + 3, z + e * 0.1, z + e * 0.3))
  }
  out.push(...chain(circle(z, y + 0.02, 0.15, 5, 0, Math.PI), 0.05, a, fine))
  out.push(...chain(circle(z, y + 0.48, 0.25, 12), 0.07, a, fine), block(a, b, y + 0.39, y + 0.57, z - 0.09, z + 0.09))
  out.push(...chain(circle(z, y + 1.17, 0.22, 12), 0.07, a, fine), ...chain([[z - 0.13, y + 1.17], [z + 0.13, y + 1.17]], 0.06, a, fine), ...chain([[z, y + 1.17], [z, y + 1.32]], 0.06, a, fine))
  out.push(...chain(circle(z, y + 2.34, 0.45, 16, 0.75 * Math.PI, 2.25 * Math.PI), thick, a, b))
  if (z < 4.9) out.push(...[0, 1].map((k) => slab([0, 1, 2, 3].map((i): P3 => { const t = ((i + k / 2) * Math.PI) / 2; return [a, y + 0.89 + 0.21 * Math.sin(t), z + 0.5 + 0.21 * Math.cos(t)] }), [0.14 - k * 0.03, 0, 0])))
  return out
}
/** Slender buttress with a crocketed spire at the ends of the tracery. */
const spire = (z: number, x: number) => join(block(x, x + 0.24, 13.41, 14.9, z - 0.12, z + 0.12), block(x, x + 0.3, 14.9, 15.05, z - 0.17, z + 0.17),
  slab([[x, 15.05, z - 0.14], [x, 15.05, z + 0.14], [x, 16.5, z + 0.02], [x, 16.5, z - 0.02]], [0.24, 0, 0]),
  ...[0, 1, 2, 3].map((i) => block(x, x + 0.26, 15.2 + i * 0.32, 15.28 + i * 0.32, z - 0.17 + i * 0.03, z + 0.17 - i * 0.03)))
/** Ribs and curved webs that close a room towards the front of the tower. */
function apse(s: number, e: number, top: number, spring: number): Skin[] {
  const key: P3 = [-5, top, s * MID], feet: P3[] = [[-4.95, spring, s * MID + e * ROOM], [-2.8, spring, s * MID + e * 1.6], [-2.8, spring, s * MID]]
  const on = (p: P3, t: number): P3 => { const a = (t * Math.PI) / 2; return [p[0] + (key[0] - p[0]) * (1 - Math.cos(a)), spring + (top - spring) * Math.sin(a), p[2] + (key[2] - p[2]) * (1 - Math.cos(a))] }
  const webs: Solid[] = [], ribs: Solid[] = []
  for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) {
    const q = [on(feet[k], i / 5), on(feet[k + 1], i / 5), on(feet[k + 1], (i + 1) / 5), on(feet[k], (i + 1) / 5)]
    webs.push(hexa(q, q.map((p): P3 => [p[0] + 0.12, p[1] + 0.2, p[2] + e * 0.04])))
    const r = [q[0], q[3]].map((p): P3 => [p[0] - 0.08, p[1] - 0.05, p[2]])
    ribs.push(slab([r[0], r[1], [r[1][0], r[1][1] - 0.22, r[1][2]], [r[0][0], r[0][1] - 0.22, r[0][2]]], [0.1, 0, 0.16]))
  }
  return [{ color: vault, solid: join(...webs) }, plain(pale, ...ribs)]
}
const gargoyle = (x: number, y: number, z: number): Skin => plain(trim, slab([[x, y - 0.2, z - 0.16], [x, y - 0.2, z + 0.16], [x, y + 0.2, z + 0.16], [x, y + 0.2, z - 0.16]], [-0.9, 0.18, 0]), block(x - 1.15, x - 0.8, y - 0.05, y + 0.42, z - 0.2, z + 0.2))
/** The Valencian flag, blowing in the breeze from the sea. */
function senyera(z: number): Skin[] {
  const at = (t: number): number => -11 + 0.22 * Math.sin(t * 6), strip = (t0: number, t1: number, y0: number, y1: number) =>
    slab([[at(t0), y0, z - 0.05 - t0 * 3.6], [at(t1), y0, z - 0.05 - t1 * 3.6], [at(t1), y1, z - 0.05 - t1 * 3.6], [at(t0), y1, z - 0.05 - t0 * 3.6]], [0.03, 0, 0])
  const cloth = (y0: number, y1: number, from: number) => Array.from({ length: 6 }, (_, i) => strip(from + ((1 - from) * i) / 6, from + ((1 - from) * (i + 1)) / 6, y0, y1))
  return [plain(0x1c63b0, strip(0, 0.14, 38.6, 40.9), strip(0.14, 0.28, 38.6, 40.9)), plain(0xe0b93a, strip(0.28, 0.34, 38.6, 40.9)),
    ...Array.from({ length: 9 }, (_, i) => plain(i % 2 ? 0xc22c33 : 0xf0c430, ...cloth(38.6 + (i * 2.3) / 9, 38.6 + ((i + 1) * 2.3) / 9, 0.34)))]
}

// Moat, from the plan of the survey. Its floor and slopes stay when the towers fall.
const west: XZ[] = [[-11.7, -27.6], [-0.3, -27.6], [8.3, -18.7], [8.3, -7.4], [7.3, -6.4], [-CUT, -6.4], [0, -ZI - CUT], [0, -ZO + CUT], [-CUT, -ZO], [-14.3, -ZO]]
const positive = (r: XZ[]) => (r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]; return n + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? r : [...r].reverse())
const mirror = (r: XZ[]) => r.map(([x, z]): XZ => [x, -z])
const DEEP = -SERRANS.moat
/** Sloping foot of the towers below the street. */
const slopes = [-1, 1].flatMap((s) => {
  const q = (x: number, z: number, y: number): P3 => [x, y, s * z], o = 3.15, k = o * 0.414
  const high = [q(-14.3, ZO, 0), q(-CUT, ZO, 0), q(0, ZO - CUT, 0), q(0, ZI + CUT, 0), q(-CUT, ZI + 0.45, 0)]
  const low = [q(-14.3, ZO + o, DEEP), q(-CUT + k, ZO + o, DEEP), q(o, ZO - CUT + k, DEEP), q(o, ZI + CUT - k, DEEP), q(o - 2, ZI + 0.45, DEEP)]
  return [0, 1, 2, 3].map((i) => {
    const deep = (p: P3): P3 => [p[0] - (i === 1 || i === 2 || i === 3 ? 2 : 0), p[1], p[2] - (i < 2 ? s * 2 : i === 3 ? -s * 2 : 0)]
    return hexa([low[i], low[i + 1], deep(high[i + 1]), deep(high[i])].map((p): P3 => [p[0], DEEP, p[2]]), [high[i], high[i + 1], deep(high[i + 1]), deep(high[i])])
  })
})
/** Far side of each moat: retaining wall, with a low parapet at street level. */
const sunk = [west, mirror(west)].flatMap((r) => [...Array.from({ length: 5 }, (_, i) => [r[i], r[i + 1]] as const), [r[9], r[0]] as const].map(([a, b]) => new Face(a, b, [(r[1][0] + r[2][0] + r[8][0]) / 3 - 1, r === west ? -18 : 18])))
const pitWalls = sunk.map((f) => ({ wall: f.box(0, f.l, 0, 0.5, DEEP, -0.02), rail: f.box(-0.2, f.l + 0.2, 0, 0.45, -0.1, 0.75), cap: f.box(-0.22, f.l + 0.22, -0.05, 0.52, 0.75, 0.87) }))

function moat(): Part[] {
  const m = new Model()
  m.add('floor', 'concrete', join(...slopes), [], 0, { color: grey, ashlar: true, skins: [
    { color: 0xa79a83, solid: join(...pitWalls.map((w) => w.wall)) }, { color: 0xb7a98d, solid: join(...pitWalls.map((w) => w.rail)) }, plain(pale, ...pitWalls.map((w) => w.cap)),
    plain(0x9b907a, ...[-1, 1].map((s) => slab([[-15, DEEP, s * 5.9], [9, DEEP, s * 5.9], [9, DEEP, s * 28.5], [-15, DEEP, s * 28.5]], [0, 0.06, 0]))),
  ] })
  return m.parts
}
const tower = (s: number): XZ[] => [[BACK, s * (ZI + 0.45)], [-CUT, s * (ZI + 0.45)], [0, s * (ZI + CUT)], [0, s * (ZO - CUT)], [-CUT, s * ZO], [BACK, s * ZO]]
const FAR = 3000
export const serransSite: Site = {
  rig: { ...HEAVY, travel: 20, startCable: 36 },
  shock: 8,
  digger: { x: 14, z: 0 },
  view: { distance: 92, height: 14, ahead: 36, roof: 34, halfWidth: 24, azimuth: 0.7 },
  generate: generateSerrans,
  ground: moat,
  pit: {
    depth: SERRANS.moat,
    rings: [west, mirror(west)].map(positive),
    solids: [...slopes, ...pitWalls.flatMap((w) => [w.wall, w.rail])],
    lids: [
      [[8.3, -FAR], [FAR, -FAR], [FAR, FAR], [8.3, FAR]], [[-FAR, -FAR], [-14.3, -FAR], [-14.3, FAR], [-FAR, FAR]],
      ...[-1, 1].flatMap((s): XZ[][] => [
        [[-14.3, s * 27.6], [8.3, s * 27.6], [8.3, s * FAR], [-14.3, s * FAR]],
        [[-0.3, s * 27.6], [8.3, s * 18.7], [8.3, s * 27.6]], [[-14.3, s * ZO], [-11.7, s * 27.6], [-14.3, s * 27.6]], [[7.3, s * 6.4], [8.3, s * 7.4], [8.3, s * 6.4]],
        tower(s),
      ]),
      [[-14.4, -6.4], [8.3, -6.4], [8.3, 6.4], [-14.4, 6.4]],
    ],
  },
}
