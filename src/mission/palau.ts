import type { Part } from '../physics/structure.ts'
import { toLocal, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, mix3, Model, plate, sweep, type Curve, type P3 } from './solid.ts'

/**
 * Metres, from the middle of the shells and the level of the ponds. Profiles were
 * scaled off the elevations and sections of the original project (Calatrava,
 * Informes de la Construcción 52, 2000). The crest is set to the published 70 m.
 * Supports and thicknesses are gameplay approximations.
 */
export const PALAU = {
  tip: 84, width: 87, height: 70,
  /** Feather: landing on the western plaza and free end over the lake. */
  west: -119, east: 86, crest: 66, wing: 13.6,
  /** Stage tower, which carries the feather halfway. */
  tower: { x0: -21, x1: 0, half: 13.2, top: 54.5 },
  /** Rounded rhombus cut out of each shell. */
  opening: { half: 41.5, centre: 28.4, rise: 25.7 },
  deck: 23.6,
} as const
const P = PALAU
/** The crane comes from the plaza, so local -x runs east, towards Montolivet. */
export const palauFrame: Frame = { origin: [-351.5, 0.8], yaw: Math.PI }
const CENTRE = -231.5
const local = (x: number, y: number, z: number): P3 => {
  const [a, b] = toLocal(palauFrame, CENTRE + x, palauFrame.origin[1] + z)
  return [a, y, b]
}
const white = 0xf1f1ea

/** Point of a shell: t runs from its lower edge to its upper one. */
export function shellPoint(x: number, t: number, s: number): P3 {
  const k = Math.min(1, Math.abs(x) / P.tip), f = 1 - k * k
  const z0 = (P.width / 2) * (1 - k ** 1.5), y0 = 25 * k ** 1.1
  const z1 = 17 * f, y1 = 25 + 33.5 * f
  const dz = z0 - z1, dy = y1 - y0, l = Math.hypot(dz, dy) || 1
  const out = 8.5 * Math.sqrt(f) * 4 * t * (1 - t)
  return [x, mix(y0, y1, t) + (out * dz) / l, s * (mix(z0, z1, t) + (out * dy) / l)]
}
/** Parameter at which a shell reaches a given height. */
function shellAt(x: number, y: number) {
  let a = 0, b = 1
  for (let i = 0; i < 24; i++) {
    const t = (a + b) / 2
    if (shellPoint(x, t, 1)[1] < y) a = t
    else b = t
  }
  return (a + b) / 2
}
/** Lower or upper border of the opening. */
const cut = (x: number, side: -1 | 1) => {
  const o = P.opening, k = Math.min(1, Math.abs(x) / o.half)
  return shellAt(x, o.centre + side * o.rise * Math.max(0, 1 - k ** 1.15) ** (1 / 1.15))
}
export function featherAt(x: number) {
  return x < 0 ? P.crest - 61 * (x / P.west) ** 1.62 : P.crest - 40 * (x / P.east) ** 1.82
}

export function generatePalau(): Part[] {
  const m = new Model()
  const at = (p: P3) => local(...p)
  /** Vertical-ish skin. Keeps the outer face away from the axis on both sides. */
  const skin = (x0: number, x1: number, s: number, f: (x: number, v: number) => P3) =>
    (u: number, v: number) => at(f(s > 0 ? mix(x0, x1, u) : mix(x1, x0, u), v))
  /** Horizontal-ish slab between two borders, with its face upwards. */
  const slab = (x0: number, x1: number, s: number, f: (x: number, v: number) => P3) =>
    (u: number, v: number) => at(f(mix(x0, x1, u), s > 0 ? 1 - v : v))
  const box = (kind: Part['kind'], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, supports: number[], color = white) =>
    m.add(kind, 'concrete', sweep((t) => local(mix(x0, x1, t), (y0 + y1) / 2, (z0 + z1) / 2), () => [z1 - z0, y1 - y0], 1),
      supports, supports.length ? 1 : 0, { color })
  const beam = (kind: Part['kind'], a: P3, b: P3, w: [number, number], d: [number, number], supports: number[], color = white) =>
    m.add(kind, 'concrete', sweep((t) => at(mix3(a, b, t)), (t) => [mix(w[0], w[1], t), mix(d[0], d[1], t)], 1),
      supports, supports.length ? 1 : 0, { color })

  // Stage tower: four walls on three levels and a roof.
  const { x0: tx0, x1: tx1, half: tz, top } = P.tower
  let tower: number[] = []
  for (let level = 0; level < 3; level++) {
    const y0 = (top * level) / 3, y1 = (top * (level + 1)) / 3
    tower = ([
      [tx0, tx0 + 1, -tz, tz], [tx1 - 1, tx1, -tz, tz], [tx0 + 1.05, tx1 - 1.05, -tz, -tz + 1], [tx0 + 1.05, tx1 - 1.05, tz - 1, tz],
    ] as const).map(([a, b, c, d], i) => box('pier', a, b, y0 + 0.02, y1 - 0.02, c, d, level ? [tower[i]] : [], 0xe4e3db))
  }
  box('roof', tx0, tx1, top, top + 0.8, -tz, tz, tower, 0xd4d3cb)

  // Boat-shaped hull below the main deck. Rings narrow towards the ground.
  const rings = [{ y: 0, x: 31, z: 30 }, { y: 7.5, x: 51, z: 34 }, { y: P.deck - 1.4, x: 69, z: 36.5 }]
  const hull: number[][][] = rings.slice(1).map(() => [[], []])
  const nose = 0.985
  rings.slice(1).forEach((b, r) => {
    const a = rings[r], bays = r ? 6 : 4
    for (let i = 0; i < bays; i++)
      [-1, 1].forEach((s, side) => {
        const u0 = -nose + (2 * nose * i) / bays, u1 = u0 + (2 * nose) / bays
        const f = (u: number, v: number): P3 => [mix(a.x, b.x, v) * u, mix(a.y, b.y, v), s * mix(a.z, b.z, v) * (1 - u * u)]
        const sheet = skin(u0 + 0.0006, u1 - 0.0006, s, f)
        const lines = r
          ? Array.from({ length: 9 }, (_, k) => bars((t) => sheet(t, (k + 0.5) / 9), 0.28, 4)).flat()
          : Array.from({ length: 5 }, (_, k) => bars((t) => sheet(k / 4, t), 0.22, 1)).flat()
        hull[r][side][i] = m.add(r ? 'sill' : 'window', r ? 'concrete' : 'glass', plate(sheet, r ? 0.5 : 0.3, 4, 1),
          r ? [hull[0][side][Math.min(3, Math.floor((i * 4) / 6))], hull[0][side][Math.min(3, Math.floor(((i + 0.99) * 4) / 6))]] : [],
          r ? 1 : 0, r ? { color: 0x77868a, lines, lineColor: 0xdfe3df } : { color: 0x8fb0b4, glass: true, lines })
      })
  })
  // Inclined concrete legs, one near each corner of the hull.
  for (const e of [-1, 1]) for (const s of [-1, 1])
    beam('column', [e * 17, 0, s * 33], [e * 41, 12, s * 24], [3.4, 2.2], [2.6, 1.6], [])

  // Public gallery around the hull, level with the plaza.
  const lens = (x: number, half: number, wide: number) => wide * (1 - (x / half) ** 2)
  for (let i = 0; i < 4; i++) [-1, 1].forEach((s, side) => {
    const x0 = -44 + 22 * i, f = (x: number, v: number): P3 => [x, 8, s * mix(lens(x, 51, 33.5), lens(x, 58, 40.5), v)]
    const sheet = slab(x0 + 0.03, x0 + 21.97, s, f)
    m.add('balcony', 'concrete', plate(sheet, 0.7, 4, 1), [hull[0][side][i]], 1,
      { color: 0xe9e8e0, lines: bars((t) => at([mix(x0, x0 + 22, t), 9, s * lens(mix(x0, x0 + 22, t), 58, 40.3)]), 0.1, 4) })
  })

  // Main deck, broken at the tower.
  const stations = [-68, -44, -21, 0, 22, 45, 68]
  const deck: number[][] = [[], []]
  for (let i = 0; i < 6; i++) [-1, 1].forEach((s, side) => {
    const inner = i === 2 ? tz + 0.1 : 0.03
    const a = stations[i] + 0.03, b = stations[i + 1] - 0.03
    const f = (x: number, v: number): P3 => [x, P.deck, s * mix(Math.min(inner, lens(x, 70, 38.5) - 0.2), lens(x, 70, 38.5), v)]
    deck[side].push(m.add('floor', 'concrete', plate(slab(a, b, s, f), 1.3, 5, 1),
      i === 2 ? [tower[side + 2], hull[1][side][i]] : [hull[1][side][i]], 1,
      { color: 0xefeee6, lines: bars((t) => at([mix(a, b, t), P.deck + 1.1, s * (lens(mix(a, b, t), 70, 38.5) - 0.3)]), 0.12, 5) }))
  })

  // Rehearsal rooms and planted terraces, seen through the openings.
  const terrace = [-40, -21, 0, 20, 40]
  for (let i = 0; i < 4; i++) [-1, 1].forEach((s, side) => {
    const x0 = terrace[i] + 0.03, x1 = terrace[i + 1] - 0.03
    const edge = (x: number) => Math.max(13.8, lens(x, 52, 28))
    const wall = skin(x0, x1, s, (x, v) => [x, mix(P.deck + 0.05, 31.4, v), s * (edge(x) - 0.4)])
    const room = m.add('sill', 'concrete', plate(wall, 0.5, 4, 1), [deck[side][i + 1]], 1, {
      color: 0xc9cfcc, lines: Array.from({ length: 7 }, (_, k) => bars((v) => wall(k / 6, v), 0.3, 1)).flat(),
    })
    const bed = (a: number, b: number, color: number) =>
      ({ color, solid: plate(slab(x0 + 0.4, x1 - 0.4, s, (x, v) => [x, 32.35, s * mix(13.5, edge(x), mix(a, b, v))]), 0.5, 4, 1) })
    m.add('floor', 'concrete', plate(slab(x0, x1, s, (x, v) => [x, 32, s * mix(13.45, edge(x) + 0.6, v)]), 0.6, 4, 1),
      [room], 1, { color: 0xe9e8e0, skins: [bed(0.08, 0.5, 0x6f8a55), bed(0.62, 0.94, 0xa8544f)] })
  })
  // Western block and sloped roofs over the chamber hall and the upper auditorium.
  const lowBlock = box('pier', -36, tx0 - 0.05, P.deck + 0.05, 32, -tz, tz, [deck[0][1], deck[1][1]], 0xe4e3db)
  box('pier', -36, tx0 - 0.05, 32.05, 40, -tz, tz, [lowBlock], 0xe4e3db)
  const slope = (a: [number, number], b: [number, number], supports: number[]) => m.add('roof', 'concrete',
    plate((u, v) => local(mix(a[0], b[0], u), mix(a[1], b[1], u), mix(12.8, -12.8, v)), 1, 1, 1), supports, 1, {
      color: 0xdcdbd2, lines: Array.from({ length: 7 }, (_, k) => bars((t) => local(mix(a[0], b[0], (k + 0.5) / 7), mix(a[1], b[1], (k + 0.5) / 7) + 0.2, mix(12.4, -12.4, t)), 0.25, 1)).flat(),
      lineColor: 0xb9bdb8,
    })
  slope([-49, 33.6], [-36.1, 39.6], [lowBlock])
  slope([-62, 27.4], [-49.1, 33.5], [deck[0][0], deck[1][0]])
  slope([0.1, 40.5], [15, 35], [tower[1]])
  slope([15.1, 35], [30.5, 29.6], [deck[0][3], deck[1][3]])
  slope([30.6, 29.6], [47, 24.2], [deck[0][4], deck[1][4]])

  // Fins between the deck and the inside of both shells.
  const fins = new Map<string, number>()
  for (const e of [-1, 1]) [-1, 1].forEach((s, side) => {
    [47, 57, 66].forEach((x, k) => {
      const head = shellPoint(e * (x + 3), 0.72, s), foot: P3 = [e * x, P.deck, s * Math.max(1.6, lens(x, 70, 38.5) - 2)]
      const end: P3 = [head[0], head[1] - 0.8, head[2] - s * 1]
      const curve: Curve = (t) => {
        const p = mix3(foot, end, t)
        return at([p[0], p[1], p[2] + s * 1.6 * Math.sin(Math.PI * t)])
      }
      fins.set([e, s, k].join(), m.add('column', 'concrete', sweep(curve, (t) => [mix(0.9, 2.2, t), 0.9], 3),
        [deck[side][e < 0 ? 0 : 5]], 1, { color: white }))
    })
  })

  // Shells: they spring from one foot per side and grow towards both tips.
  const outer = [P.opening.half, 52, 62.5, 73, 82.6], inner = [0, 10, 20.5, 31, P.opening.half]
  for (const s of [-1, 1]) {
    const foot = box('pier', -5, 5, 0, 1.6, s > 0 ? 42.5 : -46, s > 0 ? 46 : -42.5, [])
    for (const e of [-1, 1]) {
      const panel = (a: number, b: number, lo: (x: number) => number, hi: (x: number) => number, supports: number[]) => {
        const x0 = Math.min(e * a, e * b) + 0.02, x1 = Math.max(e * a, e * b) - 0.02
        const sheet = skin(x0, x1, s, (x, v) => shellPoint(x, mix(lo(x), hi(x), v), s))
        return m.add('roof', 'steel', plate(sheet, 0.6, 4, 5), supports, 1, { color: 0xf0f1ed })
      }
      let last = foot
      for (let i = 0; i < 4; i++) last = panel(inner[i], inner[i + 1], () => 0, (x) => cut(x, -1), [last])
      let upper = -1
      for (let i = 0; i < 4; i++) {
        const fin = fins.get([e, s, i].join())
        last = panel(outer[i], outer[i + 1], () => 0, () => 0.5, fin === undefined ? [last] : [last, fin])
        const high = panel(outer[i], outer[i + 1], () => 0.5, () => 1, [last])
        if (!i) upper = high
      }
      for (let i = 3; i >= 0; i--) upper = panel(inner[i], inner[i + 1], (x) => cut(x, 1), () => 1, [upper])
    }
  }

  // Feather: it lands on the plaza, rests on the tower and flies over the lake.
  const landing = box('pier', -121, -108, 0, 7, -4, 4, [])
  const mast = (tx0 + tx1) / 2
  const struts = [-1, 1].map((s, i) =>
    beam('column', [mast, top + 0.8, s * 11.5], [mast, featherAt(mast) - 2, s * 0.6], [1.5, 1.1], [1.5, 1.1], [tower[i + 2]]))
  const cuts = [-119, -105, -91, -77, -63, -49, -35, -21, -7, 7, 21, 35, 49, 63, 75, 86]
  const spine: number[] = []
  const bay = (i: number, supports: number[]) => {
    const a = cuts[i] + 0.02, b = cuts[i + 1] - 0.02
    const thick = (x: number) => mix(2.6, 1, Math.min(1, Math.abs(x - mast) / 100))
    spine[i] = m.add('roof', 'steel', sweep((t) => {
      const x = mix(a, b, t)
      return local(x, featherAt(x) - thick(x) / 2, 0)
    }, (t) => [2.2, thick(mix(a, b, t))], 3), supports, 1, { color: 0xe3e5e3 })
    const x0 = Math.max(a, -84), x1 = Math.min(b, 84)
    if (x1 - x0 < 2) return
    for (const s of [-1, 1]) {
      const f = (x: number, v: number): P3 => {
        const w = P.wing * (1 - (x / 86) ** 2)
        return [x, featherAt(x) + 0.294 * w * v, s * (0.2 + w * v)]
      }
      const sheet = slab(x0, x1, s, f), top = (x: number, v: number): P3 => { const p = f(x, v); return at([p[0], p[1] + 0.12, p[2]]) }
      m.add('roof', 'steel', plate(sheet, 0.45, 3, 1), [spine[i]], 1, {
        color: 0xc9cdcd, lineColor: 0x5c6467,
        // Two rows of perforations run along each wing.
        lines: [0.22, 0.34].flatMap((v) => Array.from({ length: 5 }, (_, k) => ({
          a: top(mix(x0, x1, (k + 0.2) / 5), v), b: top(mix(x0, x1, (k + 0.75) / 5), v), r: 0.5,
        }))),
      })
    }
  }
  bay(7, struts)
  for (let i = 8; i < cuts.length - 1; i++) bay(i, [spine[i - 1]])
  for (let i = 6; i >= 4; i--) bay(i, [spine[i + 1]])
  bay(0, [landing])
  for (let i = 1; i <= 3; i++) bay(i, [spine[i - 1]])

  // Footbridge between the plaza and the gallery.
  const pier = beam('pier', [-92, 0, 0], [-92, 6.9, 0], [6, 9], [2, 4], [])
  box('floor', -107.9, -92.1, 7, 7.9, -6, 6, [landing, pier], 0xe9e8e0)
  box('floor', -91.9, -75.1, 7, 7.9, -6, 6, [pier], 0xe9e8e0)
  box('floor', -74.9, -52, 7, 7.9, -6, 6, [hull[0][0][0], hull[0][1][0]], 0xe9e8e0)
  return m.parts
}

export const palauSite: Site = {
  // Fictional long boom: the ball must clear the 70 m feather.
  rig: { ...HEAVY, top: 92, reach: 40, radius: 2.4, machineX: 52, minCable: 18, maxCable: 88.9, startCable: 78, travel: 50 },
  shock: 8,
  ground: 500,
  // The far end stops short of the Pont de Montolivet.
  area: { xMin: -188, xMax: 62, zMin: -72, zMax: 72 },
  slabs: false,
  view: { distance: 225, height: 32, ahead: 112, roof: 72, under: 3, halfWidth: 50, azimuth: 0.62 },
  generate: generatePalau,
}
