import type { Part, Solid } from '../physics/structure.ts'
import type { Frame } from './frame.ts'
import { Face, hexa, slab, type XZ } from './masonry.ts'
import { HEAVY, type Site } from './site.ts'
import { extrude, join, Model, regular, type Look, type P3 } from './solid.ts'

/**
 * Plaça de Bous de València (Sebastián Monleón, 1851-1860). Published: 48 sides, four
 * arcades of brick with 384 arches, a ring of 52 m and more than 17 m of height. The
 * outer diameter is the 97.6 m of OpenStreetMap, which the PNOA orthophoto confirms;
 * the 108 m of the municipal record do not fit on the ground. The heights of each
 * floor and the section of the stands were estimated from photographs.
 */
export const BOUS = { sides: 48, arches: 384, radius: 48.8, ring: 26, height: 17.6, floors: [0.02, 4.9, 8.9, 12.7, 16.3] } as const
/** Local +x looks over the carrer de Xàtiva, as in the station next door. */
export const NORD_YAW = Math.atan2(0.8996165, -0.4366808)
export const bousFrame: Frame = { origin: [-2192.8, 379.6], yaw: NORD_YAW }
type Skin = NonNullable<Look['skins']>[number]
const C: XZ = [-BOUS.radius, 0], brick = 0xb0704e, deep = 0x8d5439, stone = 0xe3d9c3, dark = 0x2b343a, seat = 0xbdb5a5, tile = 0xa86f50, iron = 0x3c4a4f, beam = 0x7a5a40
const skin = (color: number, ...solids: Solid[]): Skin => ({ color, solid: join(...solids) })
const at = (r: number, a: number): XZ => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]
/** Piece of revolution: a section of four points (radius, height) carried from one angle to the next. */
const turn = (section: [number, number][], a: number, b: number): Solid => {
  const put = (k: number) => section.map(([r, y]): P3 => { const [x, z] = at(r, k); return [x, y, z] })
  return hexa(put(a), put(b))
}
const rect = (r0: number, r1: number, y0: number, y1: number): [number, number][] => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]]
const SIDE = (2 * Math.PI) / BOUS.sides, HALF = 0.98

/** One side of the polygon on one floor: three piers, two arches and the floor of the gallery above. */
function arcade(k: number, level: number): { solid: Solid; skins: Skin[] } {
  const a = k * SIDE, b = a + SIDE, f = new Face(at(BOUS.radius, a), at(BOUS.radius, b), C), y0 = BOUS.floors[level], y1 = BOUS.floors[level + 1]
  const axes = [f.l * 0.25, f.l * 0.75], low = !level, rise = low ? 0.55 : HALF, spring = y1 - (low ? 1.35 : 0.85) - rise, w = low ? 1.12 : HALF
  const bow = (t: number, out: number) => Array.from({ length: 5 }, (_, i): P3 => { const q = (i / 4) * Math.PI; return f.at(t - w * Math.cos(q), out, spring + rise * Math.sin(q)) })
  const back = (o: number): P3 => { const p = f.at(0, 0, 0), q = f.at(0, -o, 0); return [q[0] - p[0], 0, q[2] - p[2]] }
  const piers = [[0, axes[0] - w], [axes[0] + w, axes[1] - w], [axes[1] + w, f.l]].map(([u, v]) => f.box(u, v, -0.9, 0, y0, y1))
  const heads = axes.flatMap((t) => { const c = bow(t, 0); return c.slice(1).map((p, i) => slab([c[i], p, [p[0], y1, p[2]], [c[i][0], y1, c[i][2]]], back(0.9))) })
  const floor = turn(rect(43.6, 48.1, y1 - 0.3, y1), a, b)
  const skins = [
    // Pilasters between the arches, string courses and the mouldings of the arches.
    skin(brick, ...[0, 0.5, 1].map((u) => f.box(Math.max(0, f.l * u - 0.36), Math.min(f.l, f.l * u + 0.36), 0, 0.13, y0, y1))),
    skin(low ? 0xc58a64 : 0xc98f69, f.box(0, f.l, 0, 0.24, y1 - 0.3, y1 - 0.02), f.box(0, f.l, 0, 0.17, y1 - 0.48, y1 - 0.3)),
    skin(deep, ...axes.map((t) => f.box(t - 0.16, t + 0.16, 0, 0.12, spring + rise, y1 - 0.48)), ...axes.flatMap((t) => [-1, 1].map((e) => f.box(t + e * (w + 0.13) - 0.13, t + e * (w + 0.13) + 0.13, 0, 0.09, spring - 0.16, spring)))),
    ...(low
      ? [skin(dark, ...axes.map((t) => slab([f.at(t - w, -0.55, 0.05), ...bow(t, -0.55), f.at(t + w, -0.55, 0.05)], back(0.05)))), skin(0x55656c, ...axes.flatMap((t) => [-0.66, -0.22, 0.22, 0.66].map((e) => f.box(t + e - 0.03, t + e + 0.03, -0.55, -0.48, 0.05, spring + 0.3))))]
      : [skin(stone, ...axes.flatMap((t) => [f.box(t - w, t + w, -0.4, -0.1, y0, y0 + 0.16), f.box(t - w, t + w, -0.42, -0.06, y0 + 0.84, y0 + 1), ...[-0.66, -0.22, 0.22, 0.66].map((e) => f.box(t + e - 0.1, t + e + 0.1, -0.34, -0.16, y0 + 0.16, y0 + 0.84))]))]),
  ]
  return { solid: join(...piers, ...heads, floor), skins }
}
const merge = (list: Skin[][]): Skin[] => {
  const by = new Map<number, Solid[]>()
  for (const s of list.flat()) by.set(s.color, [...(by.get(s.color) ?? []), s.solid])
  return [...by].map(([color, solids]) => skin(color, ...solids))
}

export function generateBous(): Part[] {
  const m = new Model(), [, , , , top] = BOUS.floors
  for (let k = 0; k < BOUS.sides; k += 2) {
    const sides = [k, k + 1], a = k * SIDE, turns = sides.map((i): [number, number] => [i * SIDE, (i + 1) * SIDE])
    const walls: number[] = []
    for (let level = 0; level < 4; level++) {
      const both = sides.map((i) => arcade(i, level))
      walls.push(m.add(level ? 'pier' : 'column', 'concrete', join(...both.map((v) => v.solid)), level ? [walls[level - 1]] : [], level ? 1 : 0, { color: brick, skins: merge(both.map((v) => v.skins)) }))
      // Every other storey is crushed, or the rest would stay stacked in its place.
      if (level === 0 || level === 2) m.parts[walls[level]].crumbles = true
    }
    const row = (i: number) => { const r = 26.9 + i * 1.35, y = 2.05 + i * 0.575; return rect(r, r + 1.5, y - 0.1, y + 0.42) }
    const stand = m.add('floor', 'concrete', join(...turns.map(([p, q]) => turn([[26.6, 0.02], [43.4, 0.02], [43.4, 9.2], [26.6, 1.9]], p, q))), [walls[0]], 1, {
      color: seat,
      skins: [skin(0xc9c1b1, ...turns.flatMap(([p, q]) => Array.from({ length: 10 }, (_, i) => turn(row(i), p, q)))), skin(0xa39b8c, turn([[26.9, 1.9], [40.2, 7.5], [40.2, 8.12], [26.9, 2.5]], a + SIDE * 0.96, a + SIDE * 1.04)),
        skin(0xd9c9a8, ...turns.map(([p, q]) => turn(rect(43.3, 43.6, 0.02, 12.4), p, q)))],
    })
    const posts = [a + SIDE * 0.02, a + SIDE, a + SIDE * 1.98].slice(0, 2)
    const boxes = m.add('balcony', 'concrete', join(...turns.flatMap(([p, q]) => [turn(rect(40.3, 43.55, 9.2, 9.5), p, q), turn(rect(40.3, 43.55, 12.5, 12.75), p, q)])), [stand, walls[1]], 1, {
      color: 0xcbbfa8, skins: [
        skin(iron, ...posts.map((q) => { const [x, z] = at(40.5, q); return extrude(regular(x, z, 0.12, 6), 9.5, 15.5) }), ...turns.flatMap(([p, q]) => [10.4, 13.6].map((y) => turn(rect(40.35, 40.45, y, y + 0.08), p, q)))),
        skin(0x8f8574, ...turns.flatMap(([p, q]) => [turn(rect(41.6, 43, 9.5, 10.1), p, q), turn(rect(41.6, 43, 12.75, 13.3), p, q)])),
      ],
    })
    const sill = sides.map((i) => new Face(at(BOUS.radius, i * SIDE), at(BOUS.radius, (i + 1) * SIDE), C))
    m.add('roof', 'plaster', join(...turns.map(([p, q]) => turn([[39.7, 15.3], [48.7, top], [48.7, top + 0.32], [39.7, 15.62]], p, q))), [walls[3], boxes], 2, {
      color: tile, skins: [
        skin(beam, ...turns.map(([p, q]) => turn(rect(39.9, 40.6, 15.2, 15.45), p, q))),
        skin(0xc98f69, ...sill.flatMap((f) => [f.box(0, f.l, -0.3, 0.5, top, top + 0.22), ...Array.from({ length: 5 }, (_, i) => f.box((i + 0.32) * (f.l / 5), (i + 0.68) * (f.l / 5), 0, 0.38, top - 0.35, top))])),
        skin(stone, ...sill.flatMap((f) => [f.box(0, f.l, -0.2, 0.2, top + 0.22, top + 0.42), f.box(0, f.l, -0.24, 0.24, BOUS.height - 0.2, BOUS.height), f.box(0, 0.45, -0.28, 0.28, top + 0.22, BOUS.height + 0.05),
          ...Array.from({ length: 8 }, (_, i) => { const t = 0.85 + (i * (f.l - 1)) / 8; return f.box(t - 0.11, t + 0.11, -0.12, 0.12, top + 0.42, BOUS.height - 0.2) })])),
      ],
    })
  }
  return m.parts
}
/** Sand, fence and the passage behind it. */
function arena(): Part[] {
  const m = new Model(), n = 48, whole = (section: [number, number][]) => Array.from({ length: n }, (_, i) => turn(section, i * SIDE, (i + 1) * SIDE))
  m.add('floor', 'plaster', extrude(regular(C[0], C[1], BOUS.ring + 0.6, n) as XZ[], 0.02, 0.1), [], 0, {
    color: 0xd9b57c, skins: [skin(0x9a2f28, ...whole(rect(24.2, 24.4, 0.1, 1.45))), skin(0xf0e8d8, ...whole(rect(18, 18.16, 0.1, 0.13)), ...whole(rect(24.15, 24.45, 1.45, 1.55)), ...whole(rect(15.4, 15.56, 0.1, 0.13)))],
  })
  return m.parts
}
export const bousSite: Site = {
  // Short boom: the crane works from the carrer de Xàtiva, with buildings at its back and on both flanks.
  rig: { ...HEAVY, top: 40, reach: 18, machineX: 27, startX: 27, travel: 33, minCable: 14, maxCable: 37.5, startCable: 30, chassis: 1.5 },
  digger: { x: 12, z: 0 },
  shock: 8,
  view: { distance: 96, height: 15, ahead: 40, roof: 24, halfWidth: 48, azimuth: 1.1 },
  generate: generateBous,
  ground: arena,
}
