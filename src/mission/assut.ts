import type { Part, Tie } from '../physics/structure.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, Model, plate, sweep, type P3 } from './solid.ts'

/**
 * Metres. Published: main span, deck beyond the pylon, widths, pylon height above
 * the deck, 29 stays in the median and 4 backstays. The rest is estimated from
 * photographs: see docs/REFERENCIAS_ARQUITECTURA.md.
 */
export const ASSUT = {
  span: 160,
  back: 20,
  width: [35.5, 39.2],
  pylon: 117,
  stays: 29,
  backstays: 4,
  /** Read off the PNOA orthophoto: anchorages directly, height and lean from shadows. */
  deck: 11,
  lean: 62,
  anchor: 67,
  anchorSpread: 3,
  firstStay: 6.5,
  /** Estimate. */
  depth: 2.6,
  /** Access viaducts, from the OSM outline of the bridge. Their piers are estimates. */
  north: 97,
  south: 72,
} as const
const A = ASSUT
const white = 0xf2f2ec
/** Pylon axis: leaves the deck leaning away from the span and straightens as it rises. */
export const pylonPoint = (t: number): P3 => [
  -A.span - A.lean * (1 - Math.max(0, 1 - t) ** 1.9),
  A.deck + A.pylon * t,
  0,
]
const END = -A.span - A.back
const widthAt = (x: number) =>
  x > 0 ? mix(A.width[0], 34.6, x / A.north)
    : x > -A.span ? mix(A.width[0], A.width[1], -x / A.span)
      : x > END ? A.width[1] : mix(A.width[1], 37.4, (END - x) / A.south)
/**
 * Height of the road. The real one meets the streets on top of the river banks;
 * the ground of the game is flat, so both accesses come down to it instead.
 */
export function roadAt(x: number) {
  const t = x > 0 ? x / A.north : x < END ? (END - x) / A.south : 0
  return A.deck - (A.deck - 0.3) * (8 / 7) * (t < 0.25 ? 2 * t * t : t - 0.125)
}

export function assutModel(): { parts: Part[]; ties: Tie[] } {
  const m = new Model(), ties: Tie[] = []
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    sweep((t) => [mix(x0, x1, t), (y0 + y1) / 2, (z0 + z1) / 2], () => [z1 - z0, y1 - y0], 1)
  const under = A.deck - A.depth
  const anchorTop = roadAt(-A.span - A.anchor) + 9

  const abutments = [-1, 1].map((s) => m.add('column', 'concrete',
    box(-3, -0.4, 0, under, s > 0 ? 2 : -15, s > 0 ? 15 : -2), [], 0, { color: 0xdad8cf }))
  const pier = m.add('column', 'concrete', box(-A.span - 6, -A.span + 5, 0, under, -5, 5), [], 0, { color: white })
  const block = [-1, 1].map((s) => m.add('column', 'concrete',
    sweep((t) => [-A.span - A.anchor - 1.5 * t, mix(0, anchorTop, t), s * A.anchorSpread], (t) => [mix(3, 2.2, t), mix(6, 4, t)], 1),
    [], 0, { color: white }))

  const sections = 13
  const pylon: number[] = []
  for (let i = 0; i < sections; i++) {
    const a = i / sections, b = (i + 1) / sections
    pylon.push(m.add('column', 'steel', sweep((t) => pylonPoint(mix(a, b, t)), (t) => {
      const k = mix(a, b, t)
      return [mix(4.6, 1.8, k), mix(7.5, 2.2, k)]
    }), [i ? pylon[i - 1] : pier], 1, { color: white }))
  }

  function deck(x0: number, x1: number, s: number, supports: number[], needed: number) {
    const mid = (x: number) => widthAt(x) / 2
    // One orthotropic half: flat road above, shallow curved soffit below.
    const solid = plate((u, v) => {
      const x = s > 0 ? mix(x0, x1, u) : mix(x1, x0, u)
      return [x, A.deck, s * mix(mid(x), 0.05, v)]
    }, A.depth, 1, 6)
    for (let i = 0; i < solid.vertices.length; i += 3) {
      const z = Math.abs(solid.vertices[i + 2]) / 19.6
      if (solid.vertices[i + 1] < A.deck - 1) solid.vertices[i + 1] = A.deck - A.depth + 1.9 * z * z
    }
    const rail = (z: number, y: number, r: number) => ({
      a: [x0, A.deck + y, s * z] as P3, b: [x1, A.deck + y, s * z] as P3, r })
    const w = Math.min(mid(x0), mid(x1))
    const posts = Array.from({ length: 5 }, (_, i) => {
      const x = mix(x0, x1, (i + 0.5) / 5)
      return [w - 0.3, 3.4].map((z) => ({ a: [x, A.deck, s * z] as P3, b: [x, A.deck + 1.05, s * z] as P3, r: 0.18 }))
    }).flat()
    return m.add('floor', 'steel', solid, supports, needed, {
      color: 0xe4e5e0,
      lines: [rail(w - 0.3, 1.1, 0.2), rail(w - 0.3, 0.6, 0.12), rail(3.4, 1.1, 0.2), ...posts],
      // Asphalt between the median footpath and the outer edge.
      road: { x0, x1, y: A.deck + 0.04, z0: s * 3.8, z1: s * (w - 3.2) },
    })
  }

  // Both halves of the deck hang from the pylon, so bays are built from it outwards.
  const bays = 16, step = A.span / bays
  const main: number[][] = []
  for (let i = 0; i < bays; i++) {
    const x0 = -A.span + i * step + 0.03, x1 = x0 + step - 0.06
    const mast = pylon[Math.min(sections - 1, 3 + Math.floor((i * (sections - 3)) / bays))]
    main.push([-1, 1].map((s, k) => deck(x0, x1, s,
      i ? [main[i - 1][k], mast, ...(i === bays - 1 ? [abutments[k]] : [])] : [pier, mast], 2)))
  }
  for (const s of [-1, 1]) deck(-A.span - A.back, -A.span - 0.03, s, [pier], 1)

  for (let i = 0; i < A.stays; i++) {
    const t = i / (A.stays - 1)
    const x = mix(-A.span + 17, -A.firstStay, t)
    const bay = Math.min(bays - 1, Math.floor((x + A.span) / step))
    const h = mix(0.24, 0.965, t)
    const top = pylonPoint(h)
    ties.push({ a: main[bay][0], b: pylon[Math.min(sections - 1, Math.floor(h * sections))],
      from: [x, A.deck, 0], to: top, r: 0.24, socket: true })
  }
  for (let i = 0; i < A.backstays; i++) {
    const s = i % 2 ? 1 : -1, d = i < 2 ? 0 : 1.6
    ties.push({ a: block[s > 0 ? 1 : 0], b: pylon[sections - 1],
      from: [-A.span - A.anchor - 0.6 - d, anchorTop - 0.2, s * A.anchorSpread], to: pylonPoint(0.985 - d * 0.006), r: 0.42, socket: false })
  }

  // Access viaducts: simply supported halves on walls, then a solid ramp to the street.
  const access = (from: number, to: number, bays: number, first: number[]) => {
    const x = (i: number) => mix(from, to, i / bays)
    ;[-1, 1].forEach((s, k) => {
      const walls = Array.from({ length: bays - 1 }, (_, i) => {
        const at = x(i + 1), top = roadAt(at) - 1.45
        return m.add('column', 'concrete', box(at - 0.8, at + 0.8, 0, top, s > 0 ? 6.5 : -15.5, s > 0 ? 15.5 : -6.5), [], 0, { color: 0xdad8cf })
      })
      for (let i = bays - 1; i >= 0; i--) {
        const a = Math.min(x(i), x(i + 1)) + 0.03, b = Math.max(x(i), x(i + 1)) - 0.03
        const ramp = i === bays - 1
        // Leave room for the anchorages of the backstays in the median.
        const anchor = -A.span - A.anchor, inner = a < anchor + 3 && b > anchor - 5 ? 6.3 : 0.05
        const outer = (at: number) => widthAt(at) / 2
        const point = (at: number, v: number, lift = 0): P3 => [at, roadAt(at) + lift, s * mix(inner, outer(at), v)]
        const sheet = (z0: (at: number) => number, z1: (at: number) => number, lift: number) => (u: number, v: number): P3 => {
          const at = mix(a, b, u)
          return [at, roadAt(at) + lift, s * (s > 0 ? mix(z1(at), z0(at), v) : mix(z0(at), z1(at), v))]
        }
        const strip = (color: number, z0: number, z1: number) =>
          ({ color, solid: plate(sheet(() => z0, (at) => Math.min(z1, outer(at) - 0.4), 0.05), 0.03, 4, 1) })
        const lanes = [8.6, 11.9]
        m.add('floor', 'concrete', plate(sheet(() => inner, outer, 0), ramp ? (u) => roadAt(mix(a, b, u)) - 0.03 : 1.4, 4, 2),
          ramp ? [] : [i ? walls[i - 1] : first[k], walls[i]], ramp ? 0 : 2, {
            color: 0xdedcd3,
            lines: [1.05, 0.55].flatMap((y) => bars((u) => point(mix(a, b, u), 0.985, y), y > 1 ? 0.2 : 0.12, 4))
              .concat(Array.from({ length: 5 }, (_, j) => {
                const at = mix(a, b, (j + 0.5) / 5)
                return { a: point(at, 0.985), b: point(at, 0.985, 1.05), r: 0.16 }
              })),
            skins: [strip(0x53585b, Math.max(5.4, inner), 40), strip(0xb08a78, Math.max(3.6, inner), 5.4),
              ...lanes.map((z) => strip(0xe9e9e4, z, z + 0.18))].filter((v) => v.solid.vertices.length),
          })
      }
    })
  }
  access(0, A.north, 6, abutments)
  const back = [-1, 1].map((s) => m.add('column', 'concrete',
    box(END - 0.9, END + 0.9, 0, under - 0.02, s > 0 ? 6.5 : -15.5, s > 0 ? 15.5 : -6.5), [], 0, { color: 0xdad8cf }))
  access(END, END - A.south, 4, back)
  return { parts: m.parts, ties }
}
export const generateAssut = (): Part[] => assutModel().parts

export const assutSite: Site = {
  // It starts on the northern square, at the foot of the access.
  rig: { ...HEAVY, startX: A.north + 34, travel: 18, startCable: 42, maxCable: 43.8 },
  shock: 8,
  ground: 420,
  area: { xMin: END - A.south - 14, xMax: A.north + 58, zMin: -36, zMax: 36 },
  digger: { x: A.north + 14, z: 10 },
  slabs: false,
  view: { distance: 260, height: 40, ahead: 92, under: 3.6, halfWidth: 21, azimuth: Math.PI - 0.465 },
  generate: generateAssut,
}
