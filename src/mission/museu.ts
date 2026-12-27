import type { Part } from '../physics/structure.ts'
import { toLocal, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, mix3, Model, plate, sweep, type P3 } from './solid.ts'

/** Metres. Roof footprint measured on PNOA; height published by CAC.
 * Transverse profile estimated from Via Arquitectura's section 07-050/050-09.
 * Supports and thicknesses are gameplay approximations, not structural analysis.
 */
export const MUSEU = { west: 105, east: 319, height: 55, bays: 21, trees: 5 } as const
export const museuFrame: Frame = { origin: [332, -44], yaw: 0 }
const local = (x: number, y: number, z: number): P3 => {
  const [a, b] = toLocal(museuFrame, x, z)
  return [a, y, b]
}
const width = (MUSEU.east - MUSEU.west) / MUSEU.bays
const white = 0xedece4

/** South-to-north roof: rising curved shell with a pointed crest per module. */
export function roofAt(x: number, across: number, bay: number): P3 {
  const fold = Math.cos(Math.PI * bay) ** 2, south = 16 + 8 * fold
  return local(x, south + (55 - south) * (1 - Math.max(0, 1 - across) ** 1.55) - 8 * Math.max(0, across) ** 1.2 * (1 - fold), mix(-10, -58, across))
}
/** Folded north curtain: steep lower face, turning back into its top edge. */
const northProfile: [number, number][] = [[-96, 1], [-80, 31], [-69, 44], [-62, 40]]
function northAt(x: number, height: number, bay: number): P3 {
  const t = height * 3, k = Math.min(2, Math.max(0, Math.floor(t)))
  const [z0, y0] = northProfile[k], [z1, y1] = northProfile[k + 1]
  return local(x, mix(y0, y1, t - k), mix(z0, z1, t - k) + 1.7 * Math.sin(Math.PI * bay) ** 2)
}

export function generateMuseu(): Part[] {
  const m = new Model()
  const beam = (a: P3, b: P3, w: number, d: number, supports: number[], kind: Part['kind'] = 'column') =>
    m.add(kind, 'concrete', sweep((t) => mix3(a, b, t), () => [w, d], 1), supports, supports.length ? 1 : 0, { color: white })

  // Five exposed branching concrete trees; three separate convex pieces each.
  const trees = Array.from({ length: MUSEU.trees }, (_, i) => {
    const x = mix(MUSEU.west + 20, MUSEU.east - 20, i / (MUSEU.trees - 1))
    const trunk = beam(local(x, 0.1, -60), local(x, 29, -60), 3.8, 3.2, [])
    const branches = [-1, 1].map((s) => beam(local(x, 28, -60), local(x + s * 17, 47, -58), 1.7, 1.5, [trunk]))
    return { x, trunk, branches }
  })
  const nearest = (x: number) => trees.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b)

  for (let i = 0; i < MUSEU.bays; i++) {
    const x0 = MUSEU.west + i * width, x1 = x0 + width, x = (x0 + x1) / 2
    const tree = nearest(x)
    // South arcade, with splayed arms. Keep its opening free of a convex hull.
    const foot = beam(local(x, 0.1, 0), local(x, 15, -3), 1.5, 1.9, [])
    const forks = [-1, 1].map((s) => m.add('column', 'concrete', sweep(
      (t) => local(x + s * width / 2 * t, 15 + 9 * Math.sin(t * Math.PI / 2), mix(-3, -10, t)),
      (t) => [mix(2.2, 1.1, t), 1.5], 3), [foot], 1, { color: white }))
    const roofs: number[] = []
    for (let half = 0; half < 2; half++) {
      const sheet = (u: number, v: number) => roofAt(mix(x0 + 0.03, x1 - 0.03, u), (half + v) / 2, u)
      roofs.push(m.add('roof', 'steel', plate(sheet, 0.42, 4, 3), [forks[0], forks[1], ...tree.branches], 2, {
        color: 0xe7e6df,
        lines: [0, 0.5, 1].flatMap((u) => bars((v) => sheet(u, v), u === 0.5 ? 0.18 : 0.32, 5)),
      }))
    }
    // Three profile segments in two parts: lower is planar, upper bends only 13 m.
    for (let half = 0; half < 2; half++) {
      const a = half ? 1 / 3 : 0, b = half ? 1 : 1 / 3
      // u runs west and v upwards: outer normal points north.
      const sheet = (u: number, v: number) => northAt(mix(x1 - 0.04, x0 + 0.04, u), mix(a, b, v), u)
      m.add('window', 'glass', plate(sheet, 0.18, 4, half ? 4 : 1), [tree.trunk, roofs[1]], 1, {
        color: 0x80aab3, glass: true,
        lines: [0, 0.25, 0.5, 0.75, 1].flatMap((u) => bars((v) => sheet(u, v), u === 0 || u === 1 ? 0.24 : 0.07, half ? 4 : 1))
          .concat(Array.from({ length: 7 }, (_, j) => bars((u) => sheet(u, j / 6), 0.07, 4)).flat()),
      })
    }
  }

  // Suspended exhibition platforms, divided by tree bay and level.
  for (let i = 0; i < trees.length; i++) {
    const x0 = MUSEU.west + i * (MUSEU.east - MUSEU.west) / trees.length
    const x1 = MUSEU.west + (i + 1) * (MUSEU.east - MUSEU.west) / trees.length
    for (const y of [8, 16]) m.add('floor', 'concrete', plate((u, v) => local(mix(x0, x1, u), y, mix(-8, -58, v)), 0.65, 1, 1),
      [trees[i].trunk], 1, { color: 0xcac9c1 })
  }

  // Splayed end buttresses give the elevations their distinctive skeletal outline.
  for (const end of [MUSEU.west, MUSEU.east]) {
    const sign = end === MUSEU.west ? -1 : 1
    for (let j = 0; j < 4; j++) {
      const v = (j + 0.5) / 4, z = mix(-10, -58, v)
      const a = local(end + sign * 11, 0.1, z + 4), b = roofAt(end, v, 0), mid = mix3(a, b, 0.45)
      const foot = beam(a, mid, 1.1, 1.6, [], 'pier')
      beam(mid, b, 1.1, 1.6, [foot], 'pier')
    }
  }
  return m.parts
}

export const museuSite: Site = {
  // HEAVY tops out near 30 m. This fictional long-boom variant reaches the 55 m roof.
  rig: { ...HEAVY, top: 74, reach: 34, machineX: 42, minCable: 16, maxCable: 71.5, startCable: 45, travel: 58 },
  shock: 8,
  ground: 500,
  area: { xMin: -255, xMax: 50, zMin: -70, zMax: 65 },
  slabs: false,
  view: { distance: 195, height: 28, ahead: 90, roof: 57, under: 3, halfWidth: 62, azimuth: 0.7 },
  generate: generateMuseu,
}
