import type { XY } from '../geo/projection.ts'
import type { Part } from '../physics/structure.ts'
import { facing, toLocal } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, Model, plate, sweep, type P3 } from './solid.ts'

/**
 * Two bridges in one: a straight haunched-girder viaduct to the north and a pair
 * of curved decks on V-shaped legs to the south, meeting at a stairway abutment.
 * Edges are in the frame of the complex and derive from OpenStreetMap (ODbL).
 * Heights, spans and sections are estimates: see docs/REFERENCIAS_ARQUITECTURA.md.
 */
export const MONTOLIVET = { deck: 7, spans: 6, hub: 13 } as const
const D: number = MONTOLIVET.deck
/** Straight decks: both edges at the northern end, then at the abutment. */
const straight: [XY, XY, XY, XY][] = [
  [[-217.3, -244.7], [-202.3, -251], [-147.1, -82], [-131.3, -88]],
  [[-193.9, -254.6], [-179.5, -260.6], [-122.4, -88.6], [-103.4, -86.1]],
]
/** Curved decks: west and east edge of each one, from the abutment southwards. */
const curved: [XY[], XY[]][] = [
  [
    [[-142.5, -70.6], [-136, -46.9], [-132.4, -28], [-129.7, -9.9], [-127.8, 16], [-127.8, 39.2], [-129, 59], [-130.4, 73]],
    [[-125.7, -71.3], [-122.4, -60.1], [-116, -31.4], [-112.8, -5.2], [-111.5, 14.3], [-111.7, 43.6], [-114.4, 73]],
  ],
  [
    [[-116.1, -71.8], [-108.1, -39.8], [-104.4, -18.4], [-102.7, -4.6], [-101.2, 18.4], [-101.8, 43.9], [-104.5, 73.4]],
    [[-99, -71.8], [-94.5, -54.5], [-89.8, -33.9], [-87.2, -12.7], [-85.6, 5.1], [-85.2, 21.5], [-85.5, 42.8], [-88, 73.7]],
  ],
]
export const montolivetFrame = facing([-198.4, -252.7], [-107.5, 73])

/** X of an edge at a given Z, smoothed with a Catmull-Rom curve. */
export function edgeAt(line: XY[], z: number) {
  let i = 0
  while (i < line.length - 2 && line[i + 1][1] < z) i++
  const [x1, z1] = line[i], [x2, z2] = line[i + 1]
  const slope = (a: XY, b: XY) => (b[0] - a[0]) / (b[1] - a[1])
  const m1 = i ? slope(line[i - 1], line[i + 1]) : slope(line[0], line[1])
  const m2 = i < line.length - 2 ? slope(line[i], line[i + 2]) : slope(line[i], line[i + 1])
  const h = z2 - z1, t = (z - z1) / h
  return (2 * t ** 3 - 3 * t * t + 1) * x1 + (t ** 3 - 2 * t * t + t) * h * m1 +
    (3 * t * t - 2 * t ** 3) * x2 + (t ** 3 - t * t) * h * m2
}
const local = (x: number, y: number, z: number): P3 => {
  const [a, b] = toLocal(montolivetFrame, x, z)
  return [a, y, b]
}

/** `at(u, v)` gives a point of the road: u along the bridge southwards, v from its west edge. */
type Road = (u: number, v: number) => XY

export function generateMontolivet(): Part[] {
  const m = new Model()
  const deck = (road: Road, u0: number, u1: number, walk: 0 | 1, depth: (u: number, v: number) => number,
    supports: number[], needed: number, color: number) => {
    const at = (u: number, v: number, y = D): P3 => {
      const [x, z] = road(mix(u0, u1, u), v)
      return local(x, y, z)
    }
    const strip = (a: number, b: number, y: number, tint: number) =>
      ({ color: tint, solid: plate((u, v) => at(u, mix(a, b, v), y), 0.03, 4, 1) })
    // Pavement and cycle lane on the outer side, four lanes on the rest.
    const [a, b] = walk ? [0.05, 0.72] : [0.28, 0.95]
    return m.add('floor', 'concrete', plate((u, v) => at(u, v), (u, v) => depth(mix(u0, u1, u), v), 4, 6), supports, needed, {
      color,
      lines: [0.015, 0.985].flatMap((v) => [
        ...bars((u) => at(u, v, D + 1.05), 0.16, 4), ...bars((u) => at(u, v, D + 0.55), 0.09, 4),
        ...Array.from({ length: 5 }, (_, i) => ({ a: at((i + 0.5) / 5, v), b: at((i + 0.5) / 5, v, D + 1.05), r: 0.12 })),
      ]),
      skins: [
        strip(a, b, D + 0.05, 0x55595b),
        ...[0.25, 0.5, 0.75].map((k) => strip(mix(a, b, k) - 0.005, mix(a, b, k) + 0.005, D + 0.08, 0xe7e7e2)),
        strip(walk ? 0.75 : 0.04, walk ? 0.96 : 0.25, D + 0.05, 0xb08a78),
      ],
    })
  }
  const block = (x0: number, x1: number, z0: number, z1: number, turn: (x: number, z: number) => XY = (x, z) => [x, z]) =>
    m.add('pier', 'concrete', sweep((t) => {
      const [x, z] = turn(mix(x0, x1, t), (z0 + z1) / 2)
      return local(x, (D - 1.3) / 2, z)
    }, () => [z1 - z0, D - 1.3], 1), [], 0, { color: 0xd9d4c6 })

  // Abutments: northern bank, stairway in the river bed, southern bank.
  const lean = (x: number, z: number): XY => [x, z - (x + 198) * 0.42]
  const northern = [block(-216, -203, -250.5, -246.5, lean), block(-193, -181, -250.5, -246.5, lean)]
  const middle = [block(-143, -127, -80, -73.5), block(-116, -100, -80, -73.5)]
  const southern = [block(-129, -115, 70.5, 73), block(-104, -89, 70.5, 73)]

  // North: haunched girders on pairs of rectangular columns.
  const bays = MONTOLIVET.spans * 2
  straight.forEach(([a, b, c, d], k) => {
    const road: Road = (u, v) => [mix(mix(a[0], b[0], v), mix(c[0], d[0], v), u), mix(mix(a[1], b[1], v), mix(c[1], d[1], v), u)]
    const columns = Array.from({ length: MONTOLIVET.spans - 1 }, (_, i) => [0.28, 0.72].map((v) => {
      const [x, z] = road((i + 1) / MONTOLIVET.spans, v)
      return m.add('column', 'concrete', sweep((t) => local(x, mix(0, D - 2.3, t), z), () => [2.2, 1.1], 1), [], 0, { color: 0xb9b6ac })
    }))
    const haunch = (u: number, v: number) => {
      const t = u * MONTOLIVET.spans, off = Math.abs(t - Math.round(t)) * 2
      return (v < 0.12 || v > 0.88 ? 0.55 : 1) * mix(2.2, 1.1, Math.min(1, off * 1.4))
    }
    for (let i = 0; i < bays; i++) {
      const pier = Math.floor((i + 1) / 2)
      const supports = pier === 0 ? [northern[k]] : pier === MONTOLIVET.spans ? [middle[k]] : columns[pier - 1]
      deck(road, i / bays + 0.0004, (i + 1) / bays - 0.0004, k ? 1 : 0, haunch, supports, 1, 0xbdbab0)
    }
  })

  // South: each curved deck springs from two hubs beside the central walk.
  curved.forEach(([west, east], k) => {
    const z0 = -71, z1 = 73, count = 10
    const road: Road = (u, v) => {
      const z = mix(z0, z1, u)
      return [mix(edgeAt(west, z), edgeAt(east, z), v), z]
    }
    const belly = (u: number, v: number) => {
      const middle = 1 - (2 * v - 1) ** 2
      return 0.35 + middle * mix(1.6, 1.1, Math.min(1, Math.abs(mix(z0, z1, u)) / 60))
    }
    const legs = new Map<number, number>()
    for (const s of [-1, 1]) {
      const foot = s * MONTOLIVET.hub
      const u = (foot - z0) / (z1 - z0)
      const [x, z] = road(u, 0.5)
      const hub = m.add('column', 'concrete', sweep((t) => local(x, 1.3, z + mix(-2.6, 2.6, t)), () => [3.6, 2.6], 1), [], 0, { color: 0xf0efe7 })
      // The outer leg is long and shallow; the inner one closes the triangle over the walk.
      for (const [bay, reach] of [[s < 0 ? 2 : 7, s * 38], [s < 0 ? 4 : 5, s * 3]] as const)
        legs.set(bay, m.add('column', 'concrete', sweep((t) => {
          const at = mix(foot, reach, t), w = (at - z0) / (z1 - z0)
          return local(road(w, 0.5)[0], 1.5 + (D - 3) * Math.max(0, t) ** 0.75, at)
        }, (t) => [mix(3, 7, t), mix(1.5, 0.8, t)], 4), [hub], 1, { color: 0xf0efe7 }))
    }
    const ids: number[] = []
    const lay = (i: number, supports: number[], needed: number) => {
      ids[i] = deck(road, i / count + 0.0005, (i + 1) / count - 0.0005, k ? 1 : 0, belly, supports, needed, 0xf0efe7)
    }
    for (const i of [2, 4, 5, 7]) lay(i, [legs.get(i)!], 1)
    lay(3, [ids[2], ids[4]], 1)
    lay(6, [ids[5], ids[7]], 1)
    lay(0, [middle[k]], 1)
    lay(9, [southern[k]], 1)
    lay(1, [ids[0], ids[2]], 2)
    lay(8, [ids[7], ids[9]], 2)
    // Transition over the stairway, between both bridges.
    const [, , c, d] = straight[k]
    deck((u, v) => [mix(mix(c[0], d[0], v), mix(edgeAt(west, z0), edgeAt(east, z0), v), u), mix(mix(c[1], d[1], v), z0, u)],
      0.01, 0.99, k ? 1 : 0, () => 1.2, [middle[k]], 1, 0xd9d6cc)
  })
  return m.parts
}

export const montolivetSite: Site = {
  // The bridge bends some 30 m off the line between its ends.
  rig: { ...HEAVY, travel: 52, startCable: 41 },
  shock: 8,
  ground: 480,
  area: { xMin: -352, xMax: 34, zMin: -62, zMax: 62 },
  slabs: false,
  view: { distance: 170, height: 24, ahead: 74, under: 3, halfWidth: 60 },
  generate: generateMontolivet,
}
