import type { Part } from '../physics/structure.ts'
import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, mix3, Model, plate, sweep, type P3 } from './solid.ts'

/**
 * Metres, from the middle of the plan and the level of the ponds. The plan follows
 * OpenStreetMap and the PNOA orthophoto. The crest uses the published 70 m, which
 * scales the arches read off a frontal photograph. Supports, thicknesses and
 * the interior are gameplay approximations.
 */
export const AGORA = {
  half: 51.75, width: 66, crest: 70,
  /** White arches that spring from both tips and carry the glazing. */
  arch: { y: 50, z: 17.7 },
  /** Blue horns where the skylight ends, and the foot of the glazing below them. */
  horn: { x: 41, z: 4 }, joint: 39,
  eave: 6.5, ribs: 49,
} as const
const A = AGORA
/** The crane works from the southern pond; local -x runs north along the axis. */
export const agoraFrame: Frame = facing([473.6, 48.8], [467.1, -54.5])
const at = ([x, y, z]: P3): P3 => [x - A.half, y, z]
const BAYS = 12, PANES = 10
const blue = 0x2c3288, rib = 0x4456ad, bow = 0x34459a, white = 0xf1f1ec

/** Share of the half length, 0 at the middle and 1 at a tip. */
const share = (x: number) => Math.min(1, Math.abs(x) / A.half)
export const eaveAt = (x: number): P3 => {
  const f = 1 - share(x) ** 3
  return [x, A.eave * f, (A.width / 2) * f]
}
export const archAt = (x: number): P3 => {
  const f = 1 - share(x) ** 2
  return [x, A.arch.y * f ** 0.72, A.arch.z * f ** 0.68]
}
export const crestAt = (x: number): P3 =>
  [x, A.crest * Math.sqrt(1 - share(x) ** 2.2), 6 - (6 - A.horn.z) * (x / A.horn.x) ** 2]
/** Tiled flank: v runs from the eave to the arch. */
export function flankAt(x: number, v: number): P3 {
  const k = share(x), a = eaveAt(x), b = archAt(archX(x)), p = mix3(a, b, v)
  const l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1, out = 0.9 * (1 - k ** 3) * Math.sin(Math.PI * v)
  return [p[0], p[1] + (out * (a[2] - b[2])) / l, p[2] + (out * (b[1] - a[1])) / l]
}
/** Glazing: s runs between both ends and v from the arch to the crest. */
function glassAt(s: number, v: number): P3 {
  const p = mix3(archAt(s * A.joint), crestAt(s * A.horn.x), v), out = 1.2 * Math.sin(Math.PI * v)
  return [p[0], p[1] + 0.5 * out, p[2] + 0.86 * out]
}

export function generateAgora(): Part[] {
  const m = new Model()
  const side = (s: number, p: P3): P3 => at([p[0], p[1], s * p[2]])
  /** Outward face on both sides of the axis; f runs from x0 to x1 and upwards. */
  const skin = (x0: number, x1: number, s: number, f: (x: number, v: number) => P3) =>
    (u: number, v: number) => side(s, f(s > 0 ? mix(x0, x1, u) : mix(x1, x0, u), v))

  // Exhibition halls and auditorium of CaixaForum, reduced to four drums and a deck.
  const drum = (x: number, z: number, r: number, h: number, color: number) =>
    m.add('pier', 'concrete', sweep((t) => at([x, h * t, z]), (t) => [r * mix(1.7, 2, t), r * mix(1.7, 2, t)], 1), [], 0, { color })
  const halls = [drum(-24, 0, 8, 10, 0xd9d3c2), drum(-4, -9, 6, 8, 0xc9cfb4), drum(-4, 9, 6, 8, 0xd9d3c2), drum(21, 0, 8.5, 12, 0xc9cfb4)]
  m.add('floor', 'concrete', sweep((t) => at([mix(-14, 11, t), 8.5, 0]), () => [30, 0.7], 1), halls.slice(1, 3), 1, { color: 0xe9e8e0 })

  // Flanks: leaning columns, glazed plinth, two rows of tiled panels and the arch.
  const cut = Array.from({ length: BAYS + 1 }, (_, i) => {
    const s = (2 * i) / BAYS - 1
    return 0.995 * A.half * s * (1.25 - 0.25 * s * s)
  })
  const arches: number[][] = [[], []]
  ;[-1, 1].forEach((s, k) => {
    for (let i = 0; i < BAYS; i++) {
      const a = cut[i] + 0.015, b = cut[i + 1] - 0.015, mid = (a + b) / 2, feet: number[] = []
      if (i && i < BAYS - 1) {
        const leg = (d: number) => {
          const top = eaveAt(mid + d * 1.9), foot = eaveAt(mid + d * 0.3)
          return sweep((t) => side(s, mix3([foot[0], 0.02, foot[2] - 2.6], [top[0], top[1] - 0.45, top[2] - 1.7], t)),
            (t) => [mix(0.55, 1.3, t), mix(0.5, 0.9, t)], 1)
        }
        feet.push(m.add('column', 'concrete', leg(-1), [], 0, { color: white, skins: [{ color: white, solid: leg(1) }] }))
        const pane = skin(a, b, s, (x, v) => { const e = eaveAt(x); return [x, mix(0.02, e[1] - 0.35, v), e[2] - 0.7] })
        m.add('window', 'glass', plate(pane, 0.18, 4, 1), [], 0,
          { color: 0xa9cfc6, glass: true, lines: Array.from({ length: 5 }, (_, n) => bars((t) => pane(n / 4, t), 0.12, 1)).flat() })
      }
      let last = feet
      for (const [v0, v1] of [[0, 0.5], [0.5, 1]]) {
        const sheet = skin(a, b, s, (x, v) => flankAt(x, mix(v0 + 0.0005, v1 - 0.0005, v)))
        const lines = Array.from({ length: A.ribs }, (_, n) => ((2 * n) / (A.ribs - 1) - 1) * 0.93 * A.half)
          .filter((x) => x >= cut[i] && x < cut[i + 1])
          .flatMap((x) => bars((t) => {
            // Ribs stand off the tiles in the middle and die against both borders.
            const v = mix(Math.max(0.03, v0), Math.min(0.985, v1), t), p = flankAt(x, v)
            return side(s, [p[0], p[1] + 0.3, p[2] + 0.6 + 0.4 * Math.sin(Math.PI * v)])
          }, 0.45, 4))
        last = [m.add('roof', 'steel', plate(sheet, 0.6, 4, 4), last, last.length ? 1 : 0, { color: blue, lines, lineColor: rib })]
      }
      const curve = (t: number) => {
        const x = mix(a, b, t), p = archAt(archX(x))
        return side(s, [p[0], p[1] + 0.45, p[2] + 0.1])
      }
      arches[k].push(m.add('roof', 'steel', sweep(curve, () => [1.1, 0.9], 4), last, 1, { color: archX(Math.abs(mid)) < A.joint + 1 ? white : bow }))
    }
  })

  // Glazing between arches and crest, louvres folded into a V and the central skylight.
  const louvres: number[][] = [[], []]
  ;[-1, 1].forEach((s, k) => {
    for (let i = 0; i < PANES; i++) {
      const s0 = (2 * i) / PANES - 0.9995, s1 = (2 * (i + 1)) / PANES - 1.0005
      const pane = skin(s0, s1, s, (q, v) => glassAt(q, mix(0.02, 0.985, v)))
      // Seat each pane on the arch segments below its two lower corners.
      const under = [s0, s1].map((q) => arches[k].findIndex((_, j) => q * A.joint < archX(cut[j + 1]) || j === BAYS - 1))
      const glass = m.add('window', 'glass', plate(pane, 0.35, 4, 4), [...new Set(under)].map((j) => arches[k][j]), 1, {
        color: 0x5f978f, glass: true, lineColor: 0xb4cfc8,
        lines: [...Array.from({ length: 4 }, (_, n) => bars((t) => pane(n / 4, t), 0.13, 3)),
          ...Array.from({ length: 6 }, (_, n) => bars((t) => pane(t, (n + 0.5) / 6), 0.1, 2))].flat(),
      })
      // The folded louvres face the axis, so their sheet runs from the crest down.
      const fold = (q: number, v: number): P3 => {
        const c = crestAt(q * A.horn.x)
        return [c[0], c[1] - 5.6 * v, mix(c[2] - 0.15, 1.35, v)]
      }
      const slat = skin(s0, s1, s, (q, v) => fold(q, 1 - v))
      const teeth = Array.from({ length: 6 }, (_, n) => {
        const q = mix(s0, s1, n / 6), c = crestAt(q * A.horn.x), e = crestAt(mix(s0, s1, (n + 0.8) / 6) * A.horn.x)
        return [
          { a: side(s, fold(q, 0.98)), b: side(s, fold(q, 0.02)), r: 0.22 },
          { a: side(s, [c[0], c[1] - 1.7, c[2] + 0.95]), b: side(s, [e[0], e[1] + 0.8, e[2] + 0.1]), r: 0.4 },
        ]
      }).flat()
      louvres[k].push(m.add('roof', 'steel', plate((u, v) => slat(1 - u, v), 0.3, 3, 1), [glass], 1, { color: 0xe6e7e2, lines: teeth }))
    }
  })
  for (let i = 0; i < PANES; i++) {
    const s0 = (2 * i) / PANES - 0.9995, s1 = (2 * (i + 1)) / PANES - 1.0005
    const strip = (u: number, v: number) => { const c = crestAt(mix(s0, s1, u) * A.horn.x); return at([c[0], c[1] - 5.5, mix(1.25, -1.25, v)]) }
    m.add('roof', 'steel', plate(strip, 0.4, 3, 1), [louvres[0][i], louvres[1][i]], 1, {
      color: 0x59666c, lines: Array.from({ length: 5 }, (_, n) => bars((t) => strip((n + 0.5) / 5, t), 0.18, 1)).flat(),
    })
  }

  // Folded blue bows: a flat centre and one wing per side, each in two pieces.
  for (const e of [-1, 1]) {
    const horn = crestAt(A.horn.x), tip: P3 = [A.half - 0.1, 0.02, 0]
    const crease = (t: number, s: number) => mix3([tip[0], tip[1], s * 0.12], [horn[0], horn[1], s * horn[2]], t)
    const wing = (t: number, s: number): P3 => {
      const p = archAt(mix(A.half, A.joint, t ** 1.4)), q = Math.max(0.12, p[2] - 0.7 * Math.min(1, 4 * t))
      return [p[0], Math.max(0.02, p[1]), s * q]
    }
    const face = (p: P3) => at([e * p[0], p[1], p[2]])
    let below: number[] = []
    for (const [t0, t1] of [[0.01, 0.55], [0.552, 1]]) {
      const sheet = (from: (t: number) => P3, to: (t: number) => P3) => (u: number, v: number) => {
        const t = mix(t0, t1, v)
        return face(mix3(from(t), to(t), e > 0 ? 1 - u : u))
      }
      const facets = [
        sheet((t) => crease(t, -1), (t) => crease(t, 1)),
        sheet((t) => { const c = crease(t, 1); return [c[0], c[1], c[2] + 0.03] }, (t) => wing(t, 1)),
        sheet((t) => wing(t, -1), (t) => { const c = crease(t, -1); return [c[0], c[1], c[2] - 0.03] }),
      ]
      below = facets.map((f, i) => m.add('roof', 'steel', plate(f, 0.5, 1, 4), below.length ? [below[i]] : [], below.length ? 1 : 0, { color: i ? bow : blue }))
    }
  }
  return m.parts
}
/** Position on the arch of a rib that starts at x on the eave. */
function archX(x: number) {
  return x * (0.9 + 0.1 * share(x) ** 4)
}

export const agoraSite: Site = {
  // Same fictional long boom as the Palau: both crests reach 70 m.
  rig: { ...HEAVY, top: 92, reach: 40, radius: 2.4, machineX: 52, minCable: 18, maxCable: 88.9, startCable: 60, travel: 30 },
  shock: 8,
  ground: 500,
  // The western edge stops short of the Pont de l'Assut de l'Or.
  area: { xMin: -150, xMax: 66, zMin: -44, zMax: 44 },
  digger: { x: 27, z: 0 },
  slabs: false,
  view: { distance: 205, height: 30, ahead: 98, roof: 72, under: 3, halfWidth: 42, azimuth: 1.95 },
  generate: generateAgora,
}
