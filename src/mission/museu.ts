import type { Part } from '../physics/structure.ts'
import { toLocal, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, mix, mix3, Model, plate, sweep, type P3, type Sheet } from './solid.ts'

/**
 * Metres. The transverse profile and both ends were scaled off the cross-section and
 * west elevation published by Via Arquitectura (07-050); plan positions come from
 * OpenStreetMap and the PNOA orthophoto, corrected for the lean of tall points.
 * The height is the 55 m published by CAC. Supports, thicknesses and the split
 * into pieces are gameplay approximations, not structural analysis.
 */
export const MUSEU = { west: 103.5, east: 316.5, height: 55, bays: 21, trees: 5, canopy: 3, glass: -96, deck: -113.5 } as const
export const museuFrame: Frame = { origin: [332, -44], yaw: 0 }
const local = (x: number, y: number, z: number): P3 => {
  const [a, b] = toLocal(museuFrame, x, z)
  return [a, y, b]
}
const width = (MUSEU.east - MUSEU.west) / MUSEU.bays
/** Curves are also sampled just outside 0…1, where a fractional power would not be a number. */
const pow = (t: number, e: number) => Math.max(0, t) ** e
const white = 0xf0efe8, shade = 0xdedcd2

/** Height along a polyline of (z, y) points ordered from south to north. */
type Line = readonly (readonly [number, number])[]
const along = (line: Line, t: number): [number, number] => {
  const k = Math.min(line.length - 2, Math.max(0, Math.floor(t * (line.length - 1)))), f = t * (line.length - 1) - k
  return [mix(line[k][0], line[k + 1][0], f), mix(line[k][1], line[k + 1][1], f)]
}
const heightAt = (line: Line, z: number) => {
  let k = 0
  while (k < line.length - 2 && z < line[k + 1][0]) k++
  const [a, b] = [line[k], line[k + 1]]
  return mix(a[1], b[1], (z - a[0]) / (b[0] - a[0]))
}
const crown: Line = [[-24.8, 33.3], [-29.3, 37.5], [-36.3, 42.1], [-43.4, 46], [-50.4, 48.9], [-57.4, 51.2], [-66.2, 53.5], [-76.4, 55]]
/** North curtain from the terrace to its rounded top. */
const curtain: Line = [[-96, 8.4], [-90.7, 22.4], [-85.5, 37], [-82.7, 42], [-79.5, 44.2], [-75.6, 42.6]]
/** 1 on the ridges, which end in spikes, and 0 on the valleys between them. */
const fold = (u: number) => 1 - Math.abs(2 * u - 1)

/** Folded roof: u crosses a bay from west to east and t runs from the south edge to the north one. */
export function roofAt(bay: number, u: number, t: number): P3 {
  const f = fold(u), z = mix(-24.8, mix(-67, -76.4, f), t)
  return [MUSEU.west + (bay + u) * width, heightAt(crown, z) - 1.5 * (1 - f), z]
}
function curtainAt(bay: number, u: number, t: number): P3 {
  const [z, y] = along(curtain, t)
  return [MUSEU.west + (bay + u) * width, y, z + mix(0.5, 1.9, t) * fold(u)]
}

/** Nodes of the end trusses: feet on the ground, lower chord and roof edge. */
const chordZ = [-76.8, -66.7, -56.6, -46.2, -35.7, -25.3]
const lower = [42.2, 38.7, 34.8, 29.6, 23.3, 15]
const upper = [42.4, 50.9, 48.8, 44.6, 39, 31.4]
const spread = [11.5, 13.5, 12, 8.5, 5]
const vault = (z: number) => 15.7 * Math.sqrt(Math.max(0, 1 - ((z + 41.5) / 31.9) ** 2))

export function generateMuseu(): Part[] {
  const m = new Model()
  const at = (p: P3) => local(...p)
  const beam = (a: P3, b: P3, w: [number, number], d: [number, number], supports: number[], kind: Part['kind'] = 'column') =>
    m.add(kind, 'concrete', sweep((t) => at(mix3(a, b, t)), (t) => [mix(w[0], w[1], t), mix(d[0], d[1], t)], 1),
      supports, supports.length ? 1 : 0, { color: white })
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number): Sheet => (u, v) => local(mix(x0, x1, u), y, mix(z0, z1, v))

  // Five leaning concrete trees behind the curtain hold the north half of the roof.
  const trees = Array.from({ length: MUSEU.trees }, (_, i) => {
    const x = MUSEU.west + ((i + 0.5) * (MUSEU.east - MUSEU.west)) / MUSEU.trees
    const trunk = beam([x, 0, -70.7], [x, 34, -67.7], [5.2, 3], [3.4, 2.4], [])
    const branches = [-1, 1].map((s) => m.add('column', 'concrete',
      sweep((t) => local(x + s * (0.9 + 18 * pow(t, 1.5)), 32 + 18.2 * pow(t, 0.75), mix(-67.8, -61, t)), (t) => [mix(2.6, 1.3, t), mix(2.4, 1.3, t)], 4),
      [trunk], 1, { color: white }))
    return { x, trunk, branches }
  })
  const nearest = (x: number) => trees.reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b))

  // Exhibition floors, level with the terrace and with the southern canopy.
  for (const [i, tree] of trees.entries()) {
    const x0 = MUSEU.west + 3 + (i * (MUSEU.east - MUSEU.west - 6)) / MUSEU.trees, x1 = x0 + (MUSEU.east - MUSEU.west - 6) / MUSEU.trees - 0.05
    for (const [y, z] of [[7.4, -19], [16.8, -27]])
      m.add('floor', 'concrete', plate(slab(x0, x1, z, -66, y), 0.8, 1, 1), [tree.trunk], 1, { color: 0xcac9c1 })
  }

  // Northern terrace: a long tray on curved brackets, wider than the building.
  const decks: number[] = [], tray = (331 - 88) / 11
  for (let i = 0; i < 11; i++) {
    const x0 = 88 + i * tray + 0.03, x1 = x0 + tray - 0.06, mid = (x0 + x1) / 2
    const foot = m.add('pier', 'concrete', sweep((t) => local(mid, 7 * t, mix(-97.5, -99.5, t)), (t) => [mix(7, 15, t ** 2), mix(2.6, 9, t ** 2)], 3), [], 0, { color: white })
    decks.push(m.add('floor', 'concrete', plate(slab(x0, x1, -77.6, MUSEU.deck, 8.4), (_, v) => 0.45 + 1.1 * Math.sin(Math.PI * v), 1, 6), [foot], 1, {
      color: i > 7 ? 0x9da2a3 : shade,
      lines: [...bars((t) => local(mix(x0, x1, t), 9.5, MUSEU.deck + 0.4), 0.12, 1),
        ...Array.from({ length: 7 }, (_, k) => bars((t) => local(mix(x0, x1, (k + 0.5) / 7), 8.4 + 1.1 * t, MUSEU.deck + 0.4), 0.07, 1)).flat()],
    }))
  }

  const canopies: number[] = []
  for (let i = 0; i < MUSEU.bays; i++) {
    const x0 = MUSEU.west + i * width, x = x0 + width / 2, tree = nearest(x)
    // Southern arcade: a leaning pier, a V up to the canopy and stems that open into the spikes.
    const foot = beam([x, 0, -11.6], [x, 7.4, -17], [1.5, 1.9], [2.6, 1.8], [], 'pier')
    const low = [-1, 1].map((s) => m.add('column', 'concrete', sweep((t) =>
      local(x + s * (0.45 + (width / 2 - 0.95) * Math.sin((t * Math.PI) / 2)), mix(7, 16.2, t), mix(-16.8, -11.6, pow(t, 1.3))),
    (t) => [mix(1.1, 0.95, t), mix(1.7, 1.2, t)], 4), [foot], 1, { color: white }))
    const from = i ? x0 + 0.02 : x - 1.5, to = i < MUSEU.bays - 1 ? x0 + width - 0.02 : x + 1.5
    canopies.push(m.add('balcony', 'concrete', plate((u, v) => local(mix(from, to, u), 17.2, mix(MUSEU.canopy, -12, v)), (_, v) => mix(0.35, 1.5, v), 1, 3), low, 1, {
      color: white,
      lines: [...bars((t) => local(mix(from, to, t), 18.2, MUSEU.canopy - 0.3), 0.1, 1),
        // Bracket under the canopy, in line with the pier.
        ...bars((t) => local(x, 15.9 - 1.3 * (1 - t) ** 2, mix(-12, 1.5, t)), 0.5, 4)],
    }))
    const high = [-1, 1].map((s) => m.add('column', 'concrete', sweep((t) => {
      const open = Math.max(0, (t - 0.3) / 0.7) ** 1.7
      return local(x + s * (width / 2 - 0.5 - (width / 2 - 1) * open), mix(17.3, 31.6, t), mix(-11.6, -24.2, t))
    }, (t) => [mix(0.95, 0.8, t), 1.3], 5), [low[(s + 1) / 2]], 1, { color: white }))
    // Glass behind it folds outwards along the middle of each bay.
    const pane: Line = [[-18.6, 8], [-26.2, 17], [-22.6, 24], [-25.6, 31.4]]
    const south: Sheet = (u, v) => {
      const [z, y] = along(pane, v)
      return local(mix(x0 + 0.35, x0 + width - 0.35, u), y, z + 1.3 * fold(u))
    }
    m.add('window', 'glass', plate(south, 0.2, 2, 3), high, 1, {
      color: 0x4f7d7c, glass: true,
      lines: [...Array.from({ length: 11 }, (_, k) => bars((t) => south(t, (k + 0.5) / 11), 0.16, 2)), bars((t) => south(0.5, t), 0.16, 3)].flat(),
    })

    // Roof in three stretches; the outer ones rest on the arcade and on the trees.
    const stretch = (a: number, b: number, supports: number[], needed: number) => {
      const sheet: Sheet = (u, v) => at(roofAt(i, mix(0.003, 0.997, u), mix(a + 0.0005, b - 0.0005, v)))
      // Its underside is white too; the bluish tint cancels the warm light bounced off the ground.
      const soffit: Sheet = (u, v) => { const p = sheet(1 - u, v); return [p[0], p[1] - 1.8, p[2]] }
      return m.add('roof', 'steel', plate(sheet, 1.1, 2, 3), supports, needed, {
        skins: [{ color: 0xcfe4f6, solid: plate(soffit, 0.02, 2, 3) }],
        color: 0xaeaa9c, lineColor: white,
        lines: [...bars((v) => sheet(0.5, v), 0.6, 3), ...bars((v) => sheet(0, v), 0.34, 3),
          ...(b === 1 ? [...bars((u) => sheet(u, 1), 0.75, 2)] : [])],
      })
    }
    const front = stretch(0, 0.34, high, 1), back = stretch(0.67, 1, tree.branches, 1)
    stretch(0.34, 0.67, [front, back], 2)
    // Southern spike: the edge of the roof runs out into a horn above every pier.
    const horn: Sheet = (u, v) => {
      const p = roofAt(i, mix(0.01, 0.99, u), 0), tip: P3 = [x + (u - 0.5) * 0.5, 37, -15.6]
      return local(mix(p[0], tip[0], pow(v, 0.62)), mix(p[1], tip[1], pow(v, 1.35)) - 0.9 * (1 - fold(u)) * Math.sin(Math.PI * v), mix(p[2], tip[2], v))
    }
    m.add('roof', 'concrete', plate((u, v) => horn(1 - u, v), (_, v) => mix(1.1, 0.35, v), 4, 4), [front], 1, { color: white })

    // Curtain of folded glass: a leaning lower sheet and a rounded top that hangs from the roof.
    const deck = decks[Math.min(10, Math.max(0, Math.floor((x - 88) / tray)))]
    const sheet = (a: number, b: number): Sheet => (u, v) => at(curtainAt(i, mix(0.996, 0.004, u), mix(a, b, v)))
    const wall = (a: number, b: number, nv: number, rows: number, supports: number[], needed: number, extra: ReturnType<typeof bars> = []) => {
      const s = sheet(a, b)
      return m.add('window', 'glass', plate(s, 0.25, 2, nv), supports, needed, {
        color: 0x7fb0ab, glass: true,
        lines: [...bars((v) => s(0, v), 0.4, nv), ...bars((v) => s(0.5, v), 0.26, nv),
          ...Array.from({ length: rows }, (_, k) => bars((u) => s(u, (k + 0.5) / rows), 0.13, 2)).flat(), ...extra],
      })
    }
    const base = wall(0.002, 0.399, 2, 12, [deck], 1)
    wall(0.401, 1, 4, 7, [base, back], 2, [-1, 1].flatMap((s) =>
      bars((t) => local(mix(x + s * 0.4, x + s * width / 2, t), mix(43, 50.6, t), mix(-75.6, -67.5, t)), 0.42, 1)))
  }

  // Wide stairs come down from both ends of the canopy to the southern promenade.
  for (const [x, bay] of [[110, 0], [115.25, 1], [301, 19], [306.25, 20]]) {
    const flight: Sheet = (u, v) => local(mix(x + 0.02, x + 5.23, u), 17.2 * v + 0.15, mix(42.5, MUSEU.canopy + 0.05, v))
    const side = x === 110 || x === 301 ? 0.02 : 0.98
    m.add('floor', 'concrete', plate(flight, (_, v) => 0.15 + 1.7 * Math.sin((v * Math.PI) / 2), 1, 5), [canopies[bay]], 1, {
      color: shade, lineColor: white,
      lines: [...bars((t) => { const p = flight(side, t); return [p[0], p[1] + 1, p[2]] }, 0.14, 1), ...bars((t) => flight(side, t), 0.5, 1),
        ...Array.from({ length: 24 }, (_, k) => bars((t) => flight(t, (k + 0.5) / 24), 0.1, 1)).flat()],
    })
  }

  // Both ends: raking struts, folded white panels, louvred glass and a bulging arched wall.
  for (const s of [-1, 1]) {
    const edge = s < 0 ? MUSEU.west : MUSEU.east, out = (d: number) => edge + s * d
    /** Vertical face looking outwards; f goes from the northern to the southern side as q grows. */
    const face = (f: (q: number, v: number) => P3): Sheet => (u, v) => at(f(s > 0 ? 1 - u : u, v))
    const chord = (j: number): P3 => [out(j ? 2.6 : 0.8), lower[j], chordZ[j]], rim = (j: number): P3 => [out(0.1), upper[j], chordZ[j]]
    const struts = spread.map((d, j) => {
      const foot = (dz: number): P3 => [out(d), 0, chordZ[j] + dz]
      return [beam(foot(-0.5), chord(j), [1, 0.75], [1.3, 0.9], []), beam(foot(0.5), chord(j + 1), [1, 0.75], [1.3, 0.9], [])]
    })
    for (let j = 0; j < 5; j++) {
      const held = [struts[j][1], struts[j][0], ...(j < 4 ? [struts[j + 1][0]] : [])]
      const panel = face((q, v) => mix3(mix3(chord(j), chord(j + 1), q), mix3(rim(j), rim(j + 1), q), v))
      m.add('sill', 'concrete', plate(panel, 0.45, 3, 1), held, 1, {
        color: white, lineColor: shade,
        lines: [...bars((t) => at(mix3(chord(j), rim(j + 1), t)), 0.55, 1), ...bars((t) => at(mix3(chord(j + 1), rim(j + 1), t)), 0.7, 1),
          ...bars((t) => at(mix3(chord(j), chord(j + 1), t)), 0.6, 1)],
      })
      const louvre = face((q, v) => {
        const z = mix(chordZ[j], chordZ[j + 1], mix(0.01, 0.99, q)), foot = Math.max(0.1, z > -73 ? vault(z) : 0)
        return [out(0.2), mix(foot, mix(lower[j], lower[j + 1], q) - 0.3, v), z]
      })
      m.add('window', 'glass', plate(louvre, 0.2, 2, 1), held, 1, {
        color: 0x466d6c, glass: true,
        lines: Array.from({ length: 10 - j }, (_, k) => bars((q) => louvre(q, (k + 0.5) / (10 - j)), 0.3, 1)).flat(),
      })
    }
    // Triangle of glass that closes the curtain above the terrace.
    const flank = face((q, v) => {
      const z = mix(-95.6, -77.2, q), top = z < -79.5 ? heightAt([...curtain].reverse(), z) : 43.4
      return [out(0.2), mix(8.5, Math.max(9, top), v), z]
    })
    const corner = m.add('window', 'glass', plate(flank, 0.2, 4, 2), [decks[s < 0 ? 0 : 10]], 1, {
      color: 0x5b8683, glass: true,
      lines: Array.from({ length: 14 }, (_, k) => bars((q) => flank(q, (k + 0.5) / 14), 0.24, 1)).flat(),
    })
    beam([out(0.8), 8.5, -95.8], [out(0.8), 41, -83.6], [1, 0.8], [1.2, 0.9], [corner])
    beam([out(0.8), 8.5, -78.2], [out(0.8), 28, -88], [0.8, 0.7], [0.9, 0.7], [corner])
    for (const [a, b] of [[-73.2, -41.6], [-41.4, -9.8]]) {
      const shell = face((q, v) => {
        const z = mix(a, b, q)
        return [out(0.3 + 4.2 * Math.sqrt(vault(z) / 15.7) * Math.cos((v * Math.PI) / 2)), Math.max(0.02, vault(z) * v), z]
      })
      m.add('pier', 'concrete', plate(shell, 0.6, 5, 4), [], 0, { color: 0xe2dfd4 })
    }
  }
  return m.parts
}

export const museuSite: Site = {
  // HEAVY tops out near 30 m. This fictional long-boom variant reaches the 55 m roof.
  rig: { ...HEAVY, top: 74, reach: 34, machineX: 42, minCable: 16, maxCable: 71.5, startCable: 45, travel: 62 },
  // Wider than elsewhere: this is the longest building and it has twice as many pieces.
  shock: 12,
  ground: 500,
  area: { xMin: -255, xMax: 50, zMin: -78, zMax: 65 },
  slabs: false,
  view: { distance: 195, height: 28, ahead: 90, roof: 57, under: 3, halfWidth: 62, azimuth: 0.4 },
  generate: generateMuseu,
}
