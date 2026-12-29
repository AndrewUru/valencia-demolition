import type { Part, Solid } from '../physics/structure.ts'
import { NORD_YAW } from './bous.ts'
import type { Frame } from './frame.ts'
import { block, Face, slab, type XZ } from './masonry.ts'
import { HEAVY, type Site } from './site.ts'
import { extrude, join, mix, Model, regular, sweep, type Look, type P3 } from './solid.ts'

/**
 * Estació del Nord (Demetrio Ribes, 1906-1917). The municipal record gives the shed:
 * 196 m long and 45 m wide, 12 m high at the springing of its arches and 22 m at the
 * crown. The plan follows OpenStreetMap. Heights of the front were scaled off the
 * original elevation, in the public domain, and are good to about a metre.
 */
export const NORD = { shed: 192.4, span: 45.7, springing: 12, crown: 22, cornice: 13.4, towers: 22.6, arches: 14, front: 72.3 } as const
/** Origin at the middle of the front of the wings; -x runs along the platforms. */
export const nordFrame: Frame = { origin: [-2263.7, 452.2], yaw: NORD_YAW }
type Skin = NonNullable<Look['skins']>[number]
const cream = 0xe6cf9b, light = 0xf0dfb4, plinth = 0xa8a39a, green = 0x2f6148, red = 0x9d3d35, orange = 0xc9763a, glass = 0x2c3338, wood = 0x4a3027, steel = 0x3c4b49, sheet = 0x8d877a, tile = 0xa9674c, sky = 0x8fb0ac
const [W0, W1] = [-19.5, 26.2], MID = (W0 + W1) / 2, SPAN = (W1 - W0) / 2, BACK = -17.6, G = 6.2, U = NORD.cornice
const skin = (color: number, ...solids: Solid[]): Skin => ({ color, solid: join(...solids) })
const pinnacle = (x: number, z: number, y: number, h: number, r = 0.42): Skin[] => [
  skin(light, block(x - r, x + r, y, y + h * 0.7, z - r, z + r), block(x - r * 1.5, x + r * 1.5, y + h * 0.78, y + h, z - r * 1.5, z + r * 1.5)), skin(red, block(x - r * 1.12, x + r * 1.12, y + h * 0.3, y + h * 0.6, z - r * 1.12, z + r * 1.12)),
  skin(green, block(x - r * 1.25, x + r * 1.25, y + h * 0.7, y + h * 0.78, z - r * 1.25, z + r * 1.25))]
const pane = (f: Face, t: number, w: number, y0: number, y1: number, color = glass): Skin[] => [skin(light, f.box(t - w - 0.14, t + w + 0.14, 0, 0.09, y0 - 0.25, y1 + 0.14)), skin(color, f.box(t - w, t + w, 0, 0.12, y0, y1)), skin(wood, f.box(t - 0.05, t + 0.05, 0, 0.16, y0, y1), f.box(t - w, t + w, 0, 0.16, mix(y0, y1, 0.7), mix(y0, y1, 0.7) + 0.09))]
/** Orange blossom and leaves in ceramic: a green band with fruit. */
const garland = (f: Face, a: number, b: number, y: number, h = 0.4, out = 0.13): Skin[] => {
  const n = Math.max(1, Math.round((b - a) / 0.8))
  return [skin(green, f.box(a, b, 0, out, y, y + h)), skin(orange, ...Array.from({ length: n }, (_, i) => { const t = a + ((i + 0.5) * (b - a)) / n; return f.box(t - 0.12, t + 0.12, 0, out + 0.07, y + h * 0.25, y + h * 0.75) }))]
}
const crest = (f: Face, y: number, h: number, step = 1.15): Skin => {
  const n = Math.max(1, Math.round(f.l / step)), p = f.l / n
  return skin(light, f.box(0, f.l, -0.35, 0.06, y, y + h * 0.5), ...Array.from({ length: n }, (_, i) => f.box((i + 0.22) * p, (i + 0.78) * p, -0.35, 0.06, y + h * 0.5, y + h)))
}
const arched = (f: Face, t: number, r: number, y0: number, spring: number, rise: number, out: number): Solid => {
  const o = f.at(0, 0, 0), p = f.at(0, out, 0)
  return slab([f.at(t - r, 0, y0), ...Array.from({ length: 11 }, (_, i) => { const q = (i / 10) * Math.PI; return f.at(t - r * Math.cos(q), 0, spring + rise * Math.sin(q)) }), f.at(t + r, 0, y0)], [p[0] - o[0], 0, p[2] - o[2]])
}
/** Height of the shed over a point across it. */
export const vault = (z: number, lift = 0) => {
  const h = NORD.crown - NORD.springing, r = (SPAN * SPAN + h * h) / (2 * h), d = Math.min(SPAN, Math.abs(z - MID))
  return NORD.crown - r + Math.sqrt(r * r - d * d) + lift
}

export function generateNord(): Part[] {
  const m = new Model()
  const add = (kind: Part['kind'], solid: Solid, supports: number[], needed: number, color: number, skins: Skin[] = [], crumbles = false) => {
    const id = m.add(kind, 'concrete', solid, supports, needed, { color, skins })
    if (crumbles) m.parts[id].crumbles = true
    return id
  }
  const body = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => block(x0, x1, y0, y1 - 0.02, z0 + 0.01, z1 - 0.01)

  // Wings: three bays on each side of the entrance, behind a glazed canopy.
  const EDGE = 4.85, END = 26.3, bay = (END - EDGE) / 3
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = EDGE + i * bay, [z0, z1] = s > 0 ? [a, a + bay] : [-a - bay, -a], f = new Face([0, z0], [0, z1], [-9, 0]), q = f.l / 4
    const low = add('column', body(BACK, 0, 0.02, G, z0, z1), [], 0, cream, [skin(plinth, f.box(0, f.l, 0, 0.14, 0.02, 1.3)), ...[q, q * 3].flatMap((t) => [skin(light, arched(f, t, 1.32, 0.02, 3.7, 0.62, 0.1)), skin(wood, arched(f, t, 1.08, 0.02, 3.6, 0.5, 0.15)), skin(glass, f.box(t - 0.92, t - 0.08, 0, 0.18, 1.2, 3.5), f.box(t + 0.08, t + 0.92, 0, 0.18, 1.2, 3.5))]),
      ...garland(f, 0.4, f.l - 0.4, 5.1, 0.36), skin(light, f.box(0, f.l, 0, 0.3, G - 0.4, G - 0.05))], i === 1)
    add('pier', body(BACK, 0, G, U, z0, z1), [low], 1, cream, [
      ...[q, q * 3].flatMap((t) => [-0.78, 0.78].flatMap((e) => pane(f, t + e, 0.52, 7.6, 10.6))), ...[q, q * 3].flatMap((t) => garland(f, t - 1.45, t + 1.45, 10.95, 0.3)), skin(red, ...[q, q * 3].map((t) => f.box(t - 0.3, t + 0.3, 0, 0.12, 6.5, 7.05))),
      skin(light, f.box(0, 0.34, 0, 0.34, G, U), f.box(f.l - 0.34, f.l, 0, 0.34, G, U), f.box(f.l / 2 - 0.3, f.l / 2 + 0.3, 0, 0.26, G, U), f.box(0, f.l, 0, 0.42, U - 0.75, U - 0.4), f.box(0, f.l, 0, 0.6, U - 0.4, U)),
      crest(f, U, 1.05), skin(0xb98a76, block(BACK + 0.4, -0.5, U - 0.02, U + 0.06, z0 + 0.01, z1 - 0.01)), ...pinnacle(-0.1, z0 + 0.42, U, 1.85, 0.36), ...pinnacle(-0.1, (z0 + z1) / 2, U, 1.85, 0.36)])
    add('balcony', block(0.05, 3.3, 4.55, 4.72, z0 + 0.02, z1 - 0.02), [low], 1, 0x55706a, [
      skin(steel, block(3.2, 3.4, 4.35, 4.85, z0, z1), ...[0, 1, 2, 3].map((k) => { const z = mix(z0 + 0.3, z1 - 0.3, k / 3); return slab([[0.05, 5.6, z - 0.05], [0.05, 5.45, z - 0.05], [3.3, 4.6, z - 0.05], [3.3, 4.75, z - 0.05]], [0, 0, 0.1]) })), skin(0xf2e7c4, ...[1, 3].map((k) => extrude(regular(3.1, z0 + k * q, 0.2, 8), 3.95, 4.35)))])
  }

  // Entrance: mosaics by Mongrell, three windows, the clock under its arch and the eagle.
  const X = 4.9, f = new Face([X, -EDGE], [X, EDGE], [-9, 0]), c = f.l / 2
  const door = add('column', body(BACK, X, 0.02, 6.7, -EDGE, EDGE), [], 0, cream, [skin(plinth, f.box(0, c - 1.9, 0, 0.18, 0.02, 1.9), f.box(c + 1.9, f.l, 0, 0.18, 0.02, 1.9)), skin(light, arched(f, c, 2.05, 0.02, 4.7, 0.95, 0.14)), skin(wood, arched(f, c, 1.72, 0.02, 4.6, 0.75, 0.2)), skin(glass, f.box(c - 1.5, c - 0.1, 0, 0.23, 1.3, 4.4), f.box(c + 0.1, c + 1.5, 0, 0.23, 1.3, 4.4)),
    ...[1.25, f.l - 1.25].flatMap((t) => [skin(0x4a6d8c, f.box(t - 0.42, t + 0.42, 0, 0.12, 2.5, 4.9)), skin(orange, f.box(t - 0.2, t + 0.2, 0, 0.15, 2.7, 4)), skin(0xe9d8b4, f.box(t - 0.13, t + 0.13, 0, 0.17, 4, 4.35)), ...garland(f, t - 0.6, t + 0.6, 5.2, 0.5)]), ...garland(f, 0.3, f.l - 0.3, 6, 0.35), skin(light, ...[0.35, 2.35, f.l - 2.35, f.l - 0.35].map((t) => f.box(t - 0.32, t + 0.32, 0, 0.42, 1.9, 6.7)))])
  const hall = add('pier', body(BACK, X, 6.7, 12.6, -EDGE, EDGE), [door], 1, cream, [...[-3.1, -1.15, 1.15, 3.1].flatMap((e) => pane(f, c + e, Math.abs(e) > 2 ? 0.5 : 0.62, 7.7, 10.7)), skin(0x8d7446, f.box(c - 2, c + 2, 0, 0.1, 11.25, 11.6)), skin(light, ...[0.35, 2.35, f.l - 2.35, f.l - 0.35].map((t) => f.box(t - 0.32, t + 0.32, 0, 0.42, 6.7, 12.6)), f.box(0, f.l, 0, 0.3, 11.85, 12.2)),
    ...[[0xf2c417, -0.45], [0xc8102e, 0], [0x1f3f94, 0.45]].map(([color, e]) => skin(color, slab([f.at(c + e - 0.05, 0.75, 9), f.at(c + e + 0.05, 1.15, 9), f.at(c + e + 0.08, 1.3, 11), f.at(c + e - 0.02, 0.9, 11)], [0.01, 0, 0.09])))])
  for (const s of [-1, 1]) add('parapet', block(-3, X, 12.6, 14.9, s > 0 ? 3.25 : -EDGE, s > 0 ? EDGE : -3.25), [hall], 1, cream, [...pinnacle(X - 0.35, s * 4.4, 14.9, 1.7, 0.5), skin(light, block(-3, X + 0.15, 14.7, 15, s > 0 ? 3.2 : -EDGE, s > 0 ? EDGE : -3.2))])
  const gable = add('pier', slab([[-1.5, 12.6, -3.2], ...Array.from({ length: 13 }, (_, i): P3 => { const q = (i / 12) * Math.PI; return [-1.5, 15.7 + 3 * Math.sin(q), -3.2 * Math.cos(q)] }), [-1.5, 12.6, 3.2]], [X + 1.5, 0, 0]), [hall], 1, cream, [
    skin(green, slab(Array.from({ length: 20 }, (_, i) => { const q = (i / 20) * 2 * Math.PI; return f.at(c + 1.75 * Math.cos(q), 0, 15.1 + 1.75 * Math.sin(q)) }), [0.12, 0, 0])), skin(0xeef0ea, slab(Array.from({ length: 20 }, (_, i) => { const q = (i / 20) * 2 * Math.PI; return f.at(c + 1.22 * Math.cos(q), 0, 15.1 + 1.22 * Math.sin(q)) }), [0.18, 0, 0])),
    skin(glass, f.box(c - 0.04, c + 0.04, 0, 0.22, 15.1, 16), f.box(c, c + 0.62, 0, 0.22, 15.06, 15.14), ...Array.from({ length: 12 }, (_, i) => { const q = (i * Math.PI) / 6; return f.box(c + 1.04 * Math.cos(q) - 0.05, c + 1.04 * Math.cos(q) + 0.05, 0, 0.21, 15.05 + 1.04 * Math.sin(q), 15.15 + 1.04 * Math.sin(q)) })),
    ...garland(f, c - 2.6, c + 2.6, 12.75, 0.4), ...pinnacle(X - 0.3, -3.1, 12.6, 6.4, 0.42), ...pinnacle(X - 0.3, 3.1, 12.6, 6.4, 0.42)])
  add('parapet', join(extrude(regular(X - 1.2, 0, 0.6, 8), 18.6, 19.6, regular(X - 1.2, 0, 0.35, 8)), extrude(regular(X - 1.2, 0, 0.35, 10), 19.6, 19.95, regular(X - 1.2, 0, 0.62, 10)), extrude(regular(X - 1.2, 0, 0.62, 10), 19.95, 20.5, regular(X - 1.2, 0, 0.3, 10))), [gable], 1, 0xb99a58, [
    skin(0x22282b, extrude(regular(X - 1.2, 0, 0.34, 6), 20.4, 21.6, regular(X - 1.2, 0, 0.2, 6)), ...[-1, 1].map((s) => slab([[X - 1.25, 20.9, s * 0.15], [X - 1.25, 21.4, s * 0.15], [X - 1.25, 22.3, s * 1.1], [X - 1.25, 22, s * 2], [X - 1.25, 21.1, s * 1.5]], [0.12, 0, 0])), block(X - 1.1, X - 0.6, 21.5, 21.8, -0.13, 0.13))])

  // Corner towers with their crowned turrets.
  for (const s of [-1, 1]) {
    const [z0, z1] = s > 0 ? [26.3, 36.1] : [-36.1, -26.3], x0 = -3, x1 = 8.7, mid: XZ = [(x0 + x1) / 2, (z0 + z1) / 2]
    const faces = [new Face([x1, z0], [x1, z1], mid), new Face([x0, s > 0 ? z1 : z0], [x1, s > 0 ? z1 : z0], mid), new Face([0, s > 0 ? z0 : z1], [x1, s > 0 ? z0 : z1], mid)]
    const corners: XZ[] = [[x1 - 0.75, z0 + 0.75], [x1 - 0.75, z1 - 0.75], [x0 + 0.75, s > 0 ? z1 - 0.75 : z0 + 0.75], [x0 + 0.75, s > 0 ? z0 + 0.75 : z1 - 0.75]]
    const buttress = (y0: number, y1: number) => skin(light, ...corners.map(([x, z]) => block(x - 0.95, x + 0.95, y0, y1, z - 0.95, z + 0.95)))
    const windows = (y0: number, y1: number, wide: boolean) => faces.flatMap((g) => [-0.27, 0, 0.27].flatMap((e) => pane(g, g.l * (0.5 + e), e || !wide ? 0.42 : 0.72, y0, y1)))
    const a = add('column', body(x0, x1, 0.02, G, z0, z1), [], 0, cream, [skin(plinth, ...faces.map((g) => g.box(0, g.l, 0, 0.16, 0.02, 1.9))), buttress(0.02, G), ...windows(2.2, 4.9, true), ...faces.flatMap((g) => garland(g, 1.9, g.l - 1.9, 5.5, 0.35))])
    const b = add('pier', body(x0, x1, G, 11.7, z0, z1), [a], 1, cream, [buttress(G, 11.7), ...windows(7.2, 10.2, true), ...faces.flatMap((g) => garland(g, 1.9, g.l - 1.9, 10.6, 0.35)), skin(light, ...faces.map((g) => g.box(0, g.l, 0, 0.3, 11.3, 11.65)))], true)
    const d = add('pier', body(x0, x1, 11.7, 17, z0, z1), [b], 1, cream, [buttress(11.7, 17), ...windows(12.5, 14.7, false), ...faces.flatMap((g) => [skin(red, g.box(g.l / 2 - 0.75, g.l / 2 + 0.75, 0, 0.16, 15.2, 16.8)), skin(0xe0b23c, ...[-0.4, 0, 0.4].map((e) => g.box(g.l / 2 + e - 0.08, g.l / 2 + e + 0.08, 0, 0.19, 15.3, 16.7))), ...[-2.1, 2.1].flatMap((e) => garland(g, g.l / 2 + e - 0.7, g.l / 2 + e + 0.7, 15.3, 1.2))])])
    add('parapet', body(x0 + 0.3, x1 - 0.3, 17, 18.3, z0 + 0.3, z1 - 0.3), [d], 1, cream, [...faces.map((g) => crest(g, 17, 1.9, 1.9)), skin(red, ...faces.map((g) => g.box(g.l / 2 - 0.3, g.l / 2 + 0.3, 0, 0.12, 17.5, 18.1)))])
    corners.forEach(([x, z], k) => {
      const top = NORD.towers - (k === (s > 0 ? 1 : 0) ? 0 : 1)
      add('parapet', extrude(regular(x, z, 1.02, 8, 0.4), 17, top - 1.3), [d], 1, light, [skin(cream, ...regular(x, z, 1.0, 8, 0.4).map(([u, v]) => extrude(regular(u, v, 0.13, 4), 17.2, top - 1.35))), skin(green, extrude(regular(x, z, 1.05, 8, 0.4), top - 1.3, top - 0.6, regular(x, z, 1.42, 8, 0.4)), ...regular(x, z, 1.2, 8, 0.4).map(([u, v]) => extrude(regular(u, v, 0.26, 4), top - 0.6, top))), skin(orange, ...regular(x, z, 1.3, 8, 0.8).map(([u, v]) => extrude(regular(u, v, 0.14, 4), top - 1, top - 0.7)))])
    })
    // Offices behind the tower, as high as the wings.
    const [w0, w1] = s > 0 ? [26.3, 35] : [-34.5, -26.3], g = new Face([BACK, s > 0 ? w1 : w0], [x0, s > 0 ? w1 : w0], [-10, 0])
    const e = add('column', body(BACK, x0, 0.02, G, w0, w1), [], 0, cream, [skin(plinth, g.box(0, g.l, 0, 0.14, 0.02, 1.4)), ...[0.17, 0.5, 0.83].flatMap((t) => pane(g, g.l * t, 0.8, 1.9, 4.8))])
    add('pier', body(BACK, x0, G, U, w0, w1), [e], 1, cream, [...[0.17, 0.5, 0.83].flatMap((t) => pane(g, g.l * t, 0.7, 7.5, 10.6)), ...garland(g, 0.5, g.l - 0.5, 11, 0.3), crest(g, U, 1.05), skin(light, g.box(0, g.l, 0, 0.5, U - 0.5, U))])
  }

  // Shed: riveted arches on pin-jointed feet, one every 14.8 m, between two rows of offices.
  const x = (i: number) => BACK - 0.8 - (i * (NORD.shed - 1.4)) / (NORD.arches - 1), feet: number[][] = [], arcs: number[][] = []
  for (let i = 0; i < NORD.arches; i++) {
    const u = x(i)
    const pair = [W0 + 0.5, W1 - 0.5].map((z, k) => add('column', block(u - 0.35, u + 0.35, 0.02, NORD.springing, z - 0.4, z + 0.4), [], 0, steel, [skin(0x54655f, ...Array.from({ length: 6 }, (_, j) => block(u - 0.42, u + 0.42, 1.4 + j * 1.8, 1.55 + j * 1.8, z - 0.46, z + 0.46)), slab([[u - 0.1, 7.8, z], [u - 0.1, 11.6, z], [u - 0.1, vault(z + (k ? -4 : 4)) - 0.7, z + (k ? -4 : 4)]], [0.2, 0, 0]))]))
    feet.push(pair)
    const rib = (s: number, drop: number) => (t: number): P3 => { const z = MID + s * SPAN * (1 - t) * 0.985; return [u, vault(z) - drop, z] }
    const half = (s: number, k: number, more: number[]) => {
      const lattice: Solid[] = Array.from({ length: 9 }, (_, j) => { const p = rib(s, 0)(j / 9), q = rib(s, 1.35)((j + 0.5) / 9), r = rib(s, 0)((j + 1) / 9); return [[p, q], [q, r]] }).flat().map(([p, q]) => sweep((t) => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)], () => [0.1, 0.1], 1))
      return add('floor', sweep(rib(s, 0.05), () => [0.55, 0.28], 5), [pair[k], ...more], 1 + more.length, steel, [skin(steel, sweep(rib(s, 1.35), () => [0.4, 0.2], 5), ...lattice)])
    }
    const left = half(-1, 0, [])
    arcs.push([left, half(1, 1, [left])])
    if (!i) continue
    const a = x(i - 1), roofs = [-1, 1].map((s, k) => {
      const strip = (t: number, o: number): [number, number] => { const z = mix(MID + s * 3, MID + s * (SPAN + 0.3), t); return [vault(z, o) - (t > 0.98 ? 0.15 : 0), z] }
      const pieces = [0, 1, 2, 3].map((j) => { const [p, q] = [strip(j / 4, 0.12), strip((j + 1) / 4, 0.12)]; return slab([[u + 0.02, p[0], p[1]], [u + 0.02, q[0], q[1]], [u + 0.02, q[0] + 0.28, q[1]], [u + 0.02, p[0] + 0.28, p[1]]], [a - u - 0.04, 0, 0]) })
      return add('roof', join(...pieces), [arcs[i - 1][k], arcs[i][k]], 2, sheet, [skin(steel, ...[1, 2, 3].map((j) => { const [y, z] = strip(j / 4, -0.12); return block(u, a, y, y + 0.22, z - 0.09, z + 0.09) }))], k === 1)
    })
    // Glazed lantern along the crown.
    m.add('window', 'glass', block(u + 0.05, a - 0.05, NORD.crown + 0.15, NORD.crown + 1.1, MID - 3.1, MID + 3.1), roofs, 2, { color: sky, glass: true, skins: [skin(steel, ...Array.from({ length: 5 }, (_, j) => { const v = mix(u, a, j / 5); return block(v - 0.06, v + 0.06, NORD.crown + 0.1, NORD.crown + 1.18, MID - 3.2, MID + 3.2) }))] })
  }
  add('window', slab([[BACK - 0.1, U, W0 + 0.6], [BACK - 0.1, U, W1 - 0.6], ...Array.from({ length: 11 }, (_, i): P3 => { const z = mix(W1 - 2.6, W0 + 2.6, i / 10); return [BACK - 0.1, vault(z) + 0.05, z] })], [-0.25, 0, 0]), arcs[0], 1, 0x6e8580, [skin(steel, ...Array.from({ length: 13 }, (_, i) => { const z = mix(W0 + 4, W1 - 4, i / 12); return block(BACK - 0.42, BACK - 0.02, U, vault(z), z - 0.07, z + 0.07) }))])

  // Offices on both sides, with a taller pavilion halfway.
  for (const [w0, w1, s] of [[-31.3, W0, -1], [W1, 35, 1]]) for (let i = 1; i < NORD.arches; i++) {
    const a = x(i), b = i === 1 ? BACK : x(i - 1), tall = i === 7, h = tall ? 12.4 : 8.3, g = new Face([a, s > 0 ? w1 : w0], [b, s > 0 ? w1 : w0], [(a + b) / 2, MID]), r = new Face([a, s > 0 ? w0 : w1], [b, s > 0 ? w0 : w1], [(a + b) / 2, (w0 + w1) / 2]), spots = [0.13, 0.37, 0.63, 0.87]
    const base = add('column', body(a, b, 0.02, tall ? G : h, w0, w1), [], 0, cream, [skin(plinth, g.box(0, g.l, 0, 0.14, 0.02, 1.2), r.box(0, g.l, 0, 0.1, 0.02, 1)), ...spots.flatMap((t) => [...pane(g, g.l * t, 0.72, 1.7, 4.4), ...pane(r, g.l * t, 0.85, 0.3, 3.6, 0x3d5a63)]), ...garland(g, 0.4, g.l - 0.4, 5.05, 0.3), skin(light, ...[0, 0.25, 0.5, 0.75].map((t) => g.box(g.l * t, g.l * t + 0.5, 0, 0.25, 0.02, h))),
      ...(tall ? [] : [...spots.flatMap((t) => pane(g, g.l * t, 0.6, 5.7, 7.2)), crest(g, h, 0.9, 1.6), skin(sky, r.box(0.5, g.l - 0.5, -0.4, -0.2, h, NORD.springing + 0.2)), skin(steel, ...Array.from({ length: 8 }, (_, k) => r.box((k + 0.5) * (g.l / 8) - 0.05, (k + 0.5) * (g.l / 8) + 0.05, -0.45, -0.1, h, NORD.springing + 0.2))),
        skin(tile, extrude([[a + 0.02, w0 + 0.5], [b - 0.02, w0 + 0.5], [b - 0.02, w1 - 0.5], [a + 0.02, w1 - 0.5]], h, h + 1.9, [[a + 0.02, (w0 + w1) / 2 - 0.15], [b - 0.02, (w0 + w1) / 2 - 0.15], [b - 0.02, (w0 + w1) / 2 + 0.15], [a + 0.02, (w0 + w1) / 2 + 0.15]]))])], i % 2 === 0)
    if (tall) add('pier', body(a, b, G, h, w0, w1), [base], 1, cream, [...spots.flatMap((t) => pane(g, g.l * t, 0.7, 7.4, 10.4)), ...garland(g, 0.5, g.l - 0.5, 10.9, 0.35), crest(g, h, 1.1), ...[a + 0.7, b - 0.7].flatMap((u) => [w0 + 0.7, w1 - 0.7].flatMap((z) => pinnacle(u, z, h, 2.4, 0.6))), skin(tile, extrude([[a + 1.5, w0 + 1.5], [b - 1.5, w0 + 1.5], [b - 1.5, w1 - 1.5], [a + 1.5, w1 - 1.5]], h, h + 1.6, regularised(a + 4, b - 4, (w0 + w1) / 2)))])
  }
  return m.parts
}
const regularised = (a: number, b: number, z: number): XZ[] => [[a, z - 0.3], [b, z - 0.3], [b, z + 0.3], [a, z + 0.3]]
/** Polished floor of the concourse, up to the buffer stops. */
function concourse(): Part[] {
  const m = new Model()
  m.add('floor', 'plaster', block(-77, BACK - 0.05, 0.02, 0.1, W0 + 0.1, W1 - 0.1), [], 0, { color: 0xcdc6b8, skins: [skin(0x9d968a, ...Array.from({ length: 9 }, (_, i) => block(-76 + i * 7, -75.7 + i * 7, 0.1, 0.12, W0 + 1, W1 - 1))),
    skin(0x23282b, block(-76.4, -76, 4.2, 6.2, MID - 8, MID + 8)), skin(0xe39a2f, ...[0, 1, 2, 3].map((k) => block(-75.98, -75.94, 4.5 + k * 0.42, 4.68 + k * 0.42, MID - 7.4, MID + 2 + (k % 2) * 3))), skin(steel, ...[-7.5, 7.5].map((z) => block(-76.3, -76.1, 0.1, 4.2, MID + z - 0.1, MID + z + 0.1)))] })
  return m.parts
}
export const nordSite: Site = {
  rig: { ...HEAVY, startX: 41, travel: 36, startCable: 34 },
  digger: { x: 20, z: 0 },
  shock: 9,
  view: { distance: 104, height: 15, ahead: 40, roof: 30, halfWidth: 40, azimuth: 1.15 },
  generate: generateNord,
  ground: concourse,
}
