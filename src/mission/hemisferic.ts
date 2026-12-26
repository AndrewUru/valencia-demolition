import type { Part } from '../physics/structure.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, mix3, Model, plate, sweep, type Curve, type P3 } from './solid.ts'

/**
 * Metres. `length`, `width` and `dome` come from published figures. Every other
 * value was scaled off published drawings: see docs/REFERENCIAS_ARQUITECTURA.md.
 */
export const HEMISFERIC = {
  length: 100,
  width: 55,
  dome: 32,
  height: 25,
  /** Half-width and height of the concrete arch that edges the opaque roof. */
  edge: [13.6, 20],
  /** Lower arch, between sunshades and side gates. */
  lower: [22.3, 11.7],
  /** Sunshades and gates stop here; only the opaque roof reaches the tips. */
  glazed: 36.5,
  corner: 12.3,
} as const
const H = HEMISFERIC
const half = H.length / 2
const CENTER = -half
const white = 0xf3f2ea

const rise = (x: number) => 1 - (x / half) ** 2
const within = (x: number) => 1 - (x / H.glazed) ** 2
const edge = (x: number, s: number): P3 => [x, H.edge[1] * rise(x), s * H.edge[0] * rise(x)]
const lower = (x: number, s: number): P3 => {
  const w = within(x)
  return [x, 2.4 + (H.lower[1] - 2.4) * w, s * (12.1 + (H.lower[0] - 12.1) * w)]
}
const base = (x: number, s: number): P3 => [x, 0, s * (H.corner + (H.width / 2 - H.corner) * within(x))]
/** Slightly bowed line between two edges, seen in cross-section. */
function bow(a: P3, b: P3, t: number, out: number): P3 {
  const p = mix3(a, b, t), k = out * 4 * t * (1 - t)
  const dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1
  const s = Math.sign(a[2] + b[2])
  return [p[0], p[1] + (k * Math.abs(dz)) / l, p[2] + (s * k * Math.abs(dy)) / l]
}
export const roofPoint = (x: number, s: number): P3 => {
  const f = rise(x)
  return [x, f * (H.height - (H.height - H.edge[1]) * s * s), s * H.edge[0] * f]
}

/** The building's own frame is centred; the site puts its near tip at x = 0. */
const place = (p: P3): P3 => [p[0] + CENTER, p[1], p[2]]

export function generateHemisferic(): Part[] {
  const m = new Model()
  const bays = 8
  const step = (2 * H.glazed) / bays
  const at = (i: number) => -H.glazed + i * step
  // Outward face for either side of the axis: keep du × dv pointing away.
  const skin = (x0: number, x1: number, side: number, f: (x: number, t: number) => P3) =>
    (u: number, v: number) => place(f(side > 0 ? mix(x0, x1, u) : mix(x1, x0, u), v))

  // Interior dome of the projection hall, 32 m across the outside of its shell.
  const R = H.dome / 2
  let ring: number[] = []
  const sectors = 10
  for (let level = 0; level < 3; level++) {
    const lo = (level * 27 * Math.PI) / 180, hi = ((level + 1) * 27 * Math.PI) / 180
    ring = Array.from({ length: sectors }, (_, k) => {
      const turn = (2 * Math.PI) / sectors
      return m.add('pier', 'concrete', plate((u, v) => {
        const a = -(k + u) * turn, e = mix(lo, hi, v)
        return place([R * Math.cos(e) * Math.cos(a), R * Math.sin(e), R * Math.cos(e) * Math.sin(a)])
      }, 0.8, 4, 4), level ? [ring[k], ring[(k + 1) % sectors]] : [], level ? 1 : 0, { color: 0xe9e8e0 })
    })
  }
  m.add('roof', 'concrete', plate((u, v) => {
    const e = mix(80, 89.5, v) * Math.PI / 180, a = -u * 2 * Math.PI
    return place([R * Math.cos(e) * Math.cos(a), R * Math.sin(e), R * Math.cos(e) * Math.sin(a)])
  }, 0.8, 20, 2), ring, 4, { color: 0xe9e8e0 })

  // Triangular concrete supports: a foot at each tip and two splayed struts.
  const feet: number[] = []
  const struts: number[][] = []
  for (const end of [-1, 1]) {
    feet.push(m.add('column', 'concrete', sweep((t) => place([end * mix(half - 0.8, half - 5.5, t), mix(0.6, 2.4, t), 0]),
      (t) => [mix(1.6, 5, t), mix(1.2, 2.2, t)], 2), [], 0, { color: white }))
    struts.push([-1, 1].map((s) => {
      const x = end * H.glazed, top = edge(x, s), foot = base(x, s)
      return m.add('column', 'concrete', sweep((t) => place(mix3([x, 0, foot[2] + s * 0.6], top, t)),
        (t) => [mix(1.5, 2.2, t), mix(2, 1.5, t)], 2), [], 0, { color: white })
    }))
  }

  const gates: number[][] = [], shades: number[][] = []
  for (let i = 0; i < bays; i++) {
    const x0 = at(i) + 0.04, x1 = at(i + 1) - 0.04
    const pair: number[] = [], over: number[] = []
    for (const s of [-1, 1]) {
      const gate = (x: number, t: number) => bow(base(x, s), lower(x, s), t, 0.6)
      const shade = (x: number, t: number) => bow(lower(x, s), edge(x, s), t, 0.8 * Math.max(0.1, within(x)))
      const on = (f: typeof gate, x: number): Curve => (t) => place(f(x, t))
      const along = (f: typeof gate, t: number): Curve => (u) => place(f(mix(x0, x1, u), t))
      const g = m.add('sill', 'glass', plate(skin(x0, x1, s, gate), 0.3), [], 0, {
        color: 0xa9cdc9, glass: true,
        lines: [
          ...Array.from({ length: 7 }, (_, k) => bars(on(gate, mix(x0, x1, k / 6)), 0.16)).flat(),
          ...[0.25, 0.5, 0.75].flatMap((t) => bars(along(gate, t), 0.1)),
          ...bars(along(gate, 0.01), 0.35), ...bars(along(gate, 1), 0.62),
        ],
      })
      pair.push(g)
      over.push(m.add('window', 'glass', plate(skin(x0, x1, s, shade), 0.35), [g], 1, {
        color: 0xb7dad3, glass: true,
        lines: [
          // The drawings show broad panels, not the fine grid of the gates.
          ...Array.from({ length: 4 }, (_, k) => bars(on(shade, mix(x0, x1, k / 3)), 0.32)).flat(),
          ...[0.2, 0.4, 0.6, 0.8].flatMap((t) => bars(along(shade, t), 0.12)),
        ],
      }))
    }
    gates.push(pair)
    shades.push(over)
  }

  // The edge arches grow inwards from both tips, as the support graph needs.
  const stations = [-half + 1.5, -43, ...Array.from({ length: bays + 1 }, (_, i) => at(i)), 43, half - 1.5]
  const count = stations.length - 1
  const arches: number[][] = Array.from({ length: count }, () => [])
  const order = Array.from({ length: count / 2 }, (_, i) => [i, count - 1 - i]).flat()
  for (const i of order) {
    const left = i < count / 2
    const depth = left ? i : count - 1 - i
    const outer = left ? i - 1 : i + 1
    arches[i] = [-1, 1].map((s, k) => {
      const supports = depth === 0 ? [feet[left ? 0 : 1]] : [arches[outer][k]]
      if (depth === 1) supports.push(struts[left ? 0 : 1][k])
      if (depth > 1) supports.push(shades[i - 2][k])
      return m.add('balcony', 'concrete', sweep((t) => place(edge(mix(stations[i], stations[i + 1], t), s)),
        () => [1.3, 1.2]), supports, 1, { color: white })
    })
  }
  for (let i = 0; i < count; i++) {
    const x0 = stations[i] + 0.02, x1 = stations[i + 1] - 0.02
    const panel = (a: number, b: number, supports: number[]) => {
      const sheet = (u: number, v: number) => place(roofPoint(mix(x0, x1, v), mix(a, b, u)))
      // Lengthwise joints of the metal cladding.
      const lines = Array.from({ length: 6 }, (_, k) => bars((t) => sheet(k / 6, t), 0.07)).flat()
      return m.add('roof', 'steel', plate(sheet, 0.45), supports, 1, { color: 0x9a9b98, lines, lineColor: 0x696c6b })
    }
    const outer = [panel(-1, -0.5, [arches[i][0]]), panel(0.5, 1, [arches[i][1]])]
    panel(-0.5, 0, outer)
    panel(0, 0.5, outer)
  }
  return m.parts
}

export const hemisfericSite: Site = {
  // Low enough for the first swing to meet the tip of the roof.
  rig: { ...HEAVY, startCable: 42 },
  shock: 8,
  ground: 320,
  area: { xMin: -104, xMax: 34, zMin: -36, zMax: 36 },
  slabs: false,
  view: { distance: 112, height: 15, ahead: 48, roof: 28, halfWidth: 29 },
  generate: generateHemisferic,
}
