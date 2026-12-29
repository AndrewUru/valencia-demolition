import type { Part, Solid } from '../physics/structure.ts'
import { facing, type Frame } from './frame.ts'
import { arch, block, Face, head, slab, type XZ } from './masonry.ts'
import { HEAVY, type Site } from './site.ts'
import { extrude, join, mix, Model, regular, type Look, type P3 } from './solid.ts'

/**
 * Ajuntament de València. The façade measures the published 88 m and the plan
 * follows OpenStreetMap and the PNOA orthophoto. Heights were worked out by
 * perspective from two photographs that agree: one from the square and one
 * taken level with the clock. They are estimates, good to a metre or two.
 */
export const AJUNTAMENT = { facade: 88, storeys: [0.02, 7, 12.4, 17.8], cornice: 17.8, pavilion: 25.8, clock: 40, stone: 45, spire: 57, domes: 39.3 } as const
/** Local +x looks over the square. */
export const ajuntamentFrame: Frame = facing([-2457, 208], [-2534.6, 271])
type Skin = NonNullable<Look['skins']>[number]
const stone = 0xd6cab3, base = 0xc6b9a1, trim = 0xe9dfcb, groove = 0xab9d86, pale = 0xf3eee2, marble = 0xe2d9c8
const window = 0x36424a, shutter = 0x4a3b30, dark = 0x23262a, iron = 0x2d3133, tile = 0xb4694c, scales = 0x7c4338, plaster = 0xdcc593, skylight = 0x5f7f8c
const [, Y1, Y2, Y3] = AJUNTAMENT.storeys
const lift = ([x, z]: XZ, y: number): P3 => [x, y, z]
const skin = (color: number, ...solids: Solid[]): Skin => ({ color, solid: join(...solids) })

/** Moulded shapes on a wall, measured along it, out of it and up. */
const gable = (f: Face, t: number, w: number, y: number, h: number, out = 0.35): Solid[] => {
  const o = f.at(0, 0, 0), p = f.at(0, out, 0), d: P3 = [p[0] - o[0], 0, p[2] - o[2]]
  return [f.box(t - w, t + w, 0, out, y, y + 0.16), slab([f.at(t - w, 0, y + 0.16), f.at(t + w, 0, y + 0.16), f.at(t, 0, y + h)], d)]
}
/** Segmental pediment, with the coat of arms in relief. */
const bow = (f: Face, t: number, w: number, y: number, h: number, out: number): Solid => {
  const n = 10, o = f.at(0, -0.3, 0), p = f.at(0, out, 0)
  return slab(Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (i / n); return f.at(t - w * Math.cos(a), -0.3, y + h * Math.sin(a)) }), [p[0] - o[0], 0, p[2] - o[2]])
}
const balusters = (f: Face, a: number, b: number, o: number, y: number, h: number): Solid[] => {
  const n = Math.max(2, Math.round((b - a) / 0.46))
  return [f.box(a, b, o - 0.18, o + 0.18, y, y + 0.16), f.box(a, b, o - 0.2, o + 0.2, y + h - 0.18, y + h),
    ...Array.from({ length: n }, (_, i) => { const t = a + ((i + 0.5) * (b - a)) / n; return f.box(t - 0.1, t + 0.1, o - 0.1, o + 0.1, y + 0.16, y + h - 0.18) })]
}
const obelisk = (x: number, z: number, y: number, h: number, r = 0.42): Solid => join(
  block(x - r, x + r, y, y + h * 0.34, z - r, z + r), block(x - r * 1.25, x + r * 1.25, y + h * 0.34, y + h * 0.4, z - r * 1.25, z + r * 1.25),
  extrude(square(x, z, r * 0.8), y + h * 0.4, y + h, square(x, z, r * 0.42)))
const square = (x: number, z: number, r: number): XZ[] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]
/** Glazed opening with its frame, bars and, if any, shutters folded back. */
function opening(f: Face, t: number, w: number, y0: number, y1: number, shutters = false, glass = window): Skin[] {
  return [skin(trim, f.box(t - w - 0.24, t + w + 0.24, 0, 0.12, y0 - 0.12, y1 + 0.26)), skin(glass, f.box(t - w, t + w, 0, 0.15, y0, y1)),
    skin(0x6d5a48, f.box(t - 0.05, t + 0.05, 0, 0.19, y0, y1), f.box(t - w, t + w, 0, 0.19, mix(y0, y1, 0.68), mix(y0, y1, 0.68) + 0.08)),
    ...(shutters ? [skin(shutter, f.box(t - w, t - w * 0.42, 0, 0.22, y0, y1), f.box(t + w * 0.42, t + w, 0, 0.22, y0, y1))] : [])]
}
const archway = (f: Face, t: number, r: number, y: number, o: number): Solid => {
  const a = f.at(0, 0, 0), b = f.at(0, o, 0)
  return slab(Array.from({ length: 13 }, (_, i) => { const k = (i / 12) * Math.PI; return f.at(t - r * Math.cos(k), 0, y + r * Math.sin(k)) }), [b[0] - a[0], 0, b[2] - a[2]])
}
/** Joints of the rusticated ground floor. */
const joints = (f: Face, a: number, b: number): Skin => skin(groove, ...Array.from({ length: 9 }, (_, i) => f.box(a, b, 0, 0.03, 0.9 + i * 0.6, 0.96 + i * 0.6)))
const entablature = (f: Face, a: number, b: number, y: number): Skin[] => [
  skin(trim, f.box(a, b, 0, 0.22, y - 1.6, y - 1.35), f.box(a, b, 0, 0.45, y - 0.62, y - 0.36), f.box(a, b, 0, 0.8, y - 0.36, y)),
  skin(groove, ...Array.from({ length: Math.round((b - a) / 0.5) }, (_, i, l = Math.round((b - a) / 0.5)) => f.box(a + ((i + 0.25) * (b - a)) / l, a + ((i + 0.75) * (b - a)) / l, 0, 0.32, y - 0.86, y - 0.64)))]
const capital = (f: Face, t: number, w: number, y: number, o: number): Solid => join(f.box(t - w, t + w, 0, o, y, y + 0.35), f.box(t - w * 1.18, t + w * 1.18, 0, o + 0.1, y + 0.35, y + 0.75), f.box(t - w * 1.36, t + w * 1.36, 0, o + 0.18, y + 0.75, y + 0.95))
function statue(x: number, z: number, y: number, h: number): Solid {
  return join(extrude(regular(x, z, h * 0.16, 8), y, y + h * 0.5, regular(x, z, h * 0.12, 8)), extrude(regular(x, z, h * 0.12, 8), y + h * 0.5, y + h * 0.8, regular(x, z, h * 0.15, 8)), extrude(regular(x, z, h * 0.07, 8), y + h * 0.8, y + h))
}

export function generateAjuntament(): Part[] {
  const m = new Model()
  const add = (kind: Part['kind'], solid: Solid, supports: number[], needed: number, color: number, skins: Skin[] = [], extra: Look = { color }) =>
    m.add(kind, 'concrete', solid, supports, needed, { ...extra, color, skins })
  const quadrant = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => block(x0, x1, y0, y1 - 0.02, z0 + 0.01, z1 - 0.01)

  // Front wings, three bays each: rusticated ground floor, main floor with pediments and a mezzanine.
  const WING = 12
  const inner: Record<number, number[]> = {}
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const w = 22.3 / 3, za = 12.9 + i * w, zb = za + w, [z0, z1] = s > 0 ? [za, zb] : [-zb, -za]
    const f = new Face([0, z0], [0, z1], [-30, 0]), r = new Face([-WING, z0], [-WING, z1], [30, 0]), t = f.l / 2
    const a = add('column', quadrant(-WING, 0, 0.02, Y1, z0, z1), [], 0, base, [joints(f, 0, f.l),
      skin(0xb5a68d, f.box(0, f.l, 0, 0.16, 0.02, 0.9)), skin(trim, f.box(0, f.l, 0, 0.3, Y1 - 0.5, Y1 - 0.1), f.box(t - 1.35, t + 1.35, 0, 0.07, 0.9, 5.7)),
      skin(dark, f.box(t - 1, t + 1, 0, 0.1, 0.6, 5.1)), skin(iron, ...Array.from({ length: 6 }, (_, k) => f.box(t - 0.95 + k * 0.38 - 0.03, t - 0.95 + k * 0.38 + 0.03, 0.1, 0.16, 0.6, 5.1)), f.box(t - 1, t + 1, 0.1, 0.16, 3.4, 3.52)),
      skin(trim, f.box(t - 0.3, t + 0.3, 0, 0.3, 5.05, 5.95)), ...opening(r, t, 0.8, 1.5, 4.5)])
    const pilasters = (y0: number, y1: number) => skin(trim, ...[0.55, f.l - 0.55].map((u) => f.box(u - 0.55, u + 0.55, 0, 0.24, y0, y1)))
    const b = add('pier', quadrant(-WING, 0, Y1, Y2, z0, z1), [a], 1, stone, [...opening(f, t, 0.78, 8, 11, true), skin(trim, ...gable(f, t, 1.35, 11.45, 0.95), ...balusters(f, t - 1.3, t + 1.3, 0.42, Y1, 0.95), f.box(0, f.l, 0, 0.12, Y1, Y1 + 0.3)),
      pilasters(8.4, Y2), skin(trim, ...[0.55, f.l - 0.55].map((u) => f.box(u - 0.55, u + 0.55, 0, 0.4, Y1, 8.4))), skin(pale, ...[1.2, f.l - 1.2].map((u) => f.box(u - 0.12, u + 0.12, 0, 0.1, 8.7, 10.1))), ...opening(r, t, 0.7, 8, 10.8)])
    const c = add('pier', quadrant(-WING, 0, Y2, Y3, z0, z1), [b], 1, stone, [...opening(f, t, 0.68, 13.3, 15, true), pilasters(Y2, 15.1), skin(pale, ...[0.55, f.l - 0.55].map((u) => capital(f, u, 0.52, 15.1, 0.28))), ...entablature(f, 0, f.l, Y3), ...opening(r, t, 0.7, 13.2, 15)])
    add('parapet', quadrant(-WING, 0, Y3, Y3 + 0.35, z0, z1), [c], 1, 0xb87458, [skin(trim, ...balusters(f, 0, f.l, 0.2, Y3 + 0.35, 1.25), f.box(0, f.l, -0.3, 0.42, Y3, Y3 + 0.35), obelisk(0.2, z0 + 0.5, Y3 + 0.35, 3.3), obelisk(0.2, z1 - 0.5, Y3 + 0.35, 3.3), ...balusters(r, 0, r.l, 0, Y3 + 0.35, 1.1))])
    if (!i) inner[s] = [a, b, c]
  }

  // Pavilions on both sides of the entrance, with giant columns and an upper storey.
  const P = 2.4, BACK = -10, column = (z: number): Solid[] => [
    extrude(regular(P + 0.75, z, 0.62, 14), 9.35, 10.9, regular(P + 0.75, z, 0.6, 14)), extrude(regular(P + 0.75, z, 0.55, 14), 10.9, 14.9, regular(P + 0.75, z, 0.47, 14)),
    extrude(regular(P + 0.75, z, 0.5, 10), 14.9, 15.7, regular(P + 0.75, z, 0.78, 10)), block(P - 0.05, P + 1.55, 15.7, 15.95, z - 0.8, z + 0.8)]
  const tops: number[] = [], bodies: number[][] = []
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? 4.4 : -12.85, z1 = s > 0 ? 12.85 : -4.4, mid = (z0 + z1) / 2, f = new Face([P, z0], [P, z1], [-30, 0]), t = f.l / 2
    const columns = [mid - 2.75, mid + 2.75]
    const a = add('column', quadrant(BACK, P, 0.02, Y1, z0, z1), [], 0, base, [joints(f, 0, f.l), skin(0xb5a68d, f.box(0, f.l, 0, 0.2, 0.02, 0.9)), skin(trim, f.box(0, f.l, 0, 0.35, Y1 - 0.55, Y1 - 0.1)),
      skin(dark, f.box(t - 1.45, t + 1.45, 0, 0.08, 0.05, 5)), skin(iron, ...[-1, 1].flatMap((e) => [0, 1, 2].map((k) => f.box(t + e * 0.72 - 0.6, t + e * 0.72 + 0.6, 0.08, 0.13, 0.4 + k * 1.55, 1.75 + k * 1.55)))),
      skin(0x8a7a52, ...[-1, 1].flatMap((e) => [0, 1, 2].map((k) => disc(P + 0.16, 1.08 + k * 1.55, mid + e * 0.72, 1, 0, 0.42)))),
      skin(trim, ...[-2, -1, 0, 1, 2].map((k) => { const o = f.at(0, 0, 0), q = f.at(0, 0.22, 0); return slab([f.at(t + k * 0.62 - 0.27, 0, 5.05), f.at(t + k * 0.62 + 0.27, 0, 5.05), f.at(t + k * 0.8 + 0.34, 0, 6.3), f.at(t + k * 0.8 - 0.34, 0, 6.3)], [q[0] - o[0], 0, 0]) }))])
    const b = add('pier', quadrant(BACK, P, Y1, Y2, z0, z1), [a], 1, stone, [...opening(f, t, 1, 8, 11.2, true), skin(trim, f.box(t - 1.6, t + 1.6, 0, 0.3, 11.5, 11.75), ...balusters(f, t - 1.5, t + 1.5, 0.45, Y1, 1)),
      skin(trim, ...columns.map((z) => block(P, P + 1.55, Y1, 9.15, z - 0.85, z + 0.85)), ...columns.map((z) => block(P, P + 1.7, 9.15, 9.35, z - 0.95, z + 0.95)))])
    const c = add('pier', quadrant(BACK, P, Y2, Y3, z0, z1), [b], 1, stone, [skin(trim, archway(f, t, 1.62, 13.6, 0.16), f.box(t - 1.62, t + 1.62, 0, 0.16, Y2, 13.6), ...balusters(f, t - 1.25, t + 1.25, 0.25, Y2, 0.85)),
      skin(window, archway(f, t, 1.2, 13.6, 0.2), f.box(t - 1.2, t + 1.2, 0, 0.2, 12.6, 13.6)), skin(0x6d5a48, f.box(t - 0.05, t + 0.05, 0, 0.24, 12.6, 14.8), f.box(t - 1.2, t + 1.2, 0, 0.24, 13.55, 13.65)),
      ...entablature(f, 0, f.l, Y3), skin(trim, ...columns.map((z) => block(P, P + 1.45, 16, 17.4, z - 0.75, z + 0.75)), ...columns.map((z) => block(P, P + 1.95, 17.4, Y3, z - 1.1, z + 1.1)))])
    // The columns lean on the wall and fall with it.
    for (const z of columns) add('column', join(...column(z)), [b], 1, marble, [skin(pale, extrude(regular(P + 0.75, z, 0.68, 8), 9.5, 10.6, regular(P + 0.75, z, 0.64, 8)))])
    const sides = [new Face([P, z0], [BACK, z0], [0, mid]), new Face([P, z1], [BACK, z1], [0, mid])]
    const ground = [skin(trim, f.box(0, f.l, 0, 0.25, Y3, 19.7)), skin(trim, ...columns.map((z) => block(P, P + 1.25, Y3, 20.1, z - 0.7, z + 0.7)))]
    const d = add('pier', quadrant(BACK, P, Y3, 22, z0, z1), [c], 1, stone, [...ground, skin(window, f.box(t - 1.5, t + 1.5, 0, 0.06, 20.2, 22))])
    const e = add('pier', quadrant(BACK, P, 22, AJUNTAMENT.pavilion, z0, z1), [d], 1, stone, [skin(window, f.box(t - 1.5, t + 1.5, 0, 0.06, 22, 24)), skin(trim, ...[-0.62, 0.62].map((u) => f.box(t + u - 0.17, t + u + 0.17, 0, 0.3, 20.2, 24)), ...[-1.75, 1.75].map((u) => f.box(t + u - 0.2, t + u + 0.2, 0, 0.35, 20.1, 24.1)), f.box(t - 2.1, t + 2.1, 0, 0.4, 24.05, 24.4)),
      ...[f, ...sides].flatMap((g) => entablature(g, 0, g.l, AJUNTAMENT.pavilion)), ...sides.flatMap((g) => [2.6, 6.2, 9.8].flatMap((u) => [skin(window, g.box(u - 1.2, u + 1.2, 0, 0.06, 20.2, 24)), skin(trim, g.box(u - 1.65, u - 1.25, 0, 0.25, 20, 24.2), g.box(u + 1.25, u + 1.65, 0, 0.25, 20, 24.2))])),
      skin(pale, ...columns.map((z) => statue(P + 0.8, z, 20.1, 3.5)))])
    const roof = AJUNTAMENT.pavilion
    tops.push(add('parapet', quadrant(BACK, P, roof, roof + 0.3, z0, z1), [e], 1, 0x8d8a84, [skin(trim, bow(f, t, 2.9, roof, 1.75, 0.55), ...[0.6, f.l - 0.6].map((u) => f.box(u - 0.6, u + 0.6, -0.9, 0.4, roof, roof + 1.7)), ...sides.flatMap((g) => balusters(g, 1, g.l, -0.1, roof + 0.3, 1.2)), ...[z0 + 0.6, z1 - 0.6].flatMap((z) => [obelisk(P - 0.3, z, roof + 1.7, 3.2), obelisk(BACK + 0.5, z, roof + 0.3, 3)])),
      skin(pale, extrude(regular(P + 0.45, mid, 0.75, 8), roof + 0.25, roof + 1.5, regular(P + 0.45, mid, 0.95, 8)), extrude(regular(P + 0.4, mid, 0.5, 6), roof + 1.5, roof + 2.9, regular(P + 0.4, mid, 0.85, 6)))]))
    bodies.push([a, b, c, d, e])
  }

  // Centre: recessed entrance, the great window of the balcony and the coat of arms.
  const C = 1.7, half = 4.37, f = new Face([C, -half], [C, half], [-30, 0])
  const porch = add('column', quadrant(BACK, -1.5, 0.02, Y1 - 0.95, -half, half), [], 0, 0x9d8f79, [skin(dark, block(-1.55, -1.42, 0.05, 5, -1.5, 1.5)), skin(0x8a7a52, ...[-0.7, 0.7].flatMap((z) => [1.4, 2.7, 4].map((y) => disc(-1.38, y, z, 1, 0, 0.36))))])
  const lintel = add('floor', block(BACK, C, Y1 - 0.93, Y1 - 0.02, -half, half), [porch, bodies[0][0], bodies[1][0]], 2, base)
  const spring = 12.3, big = arch(2.05, spring, spring + 2.05)
  const cheeks = [-1, 1].map((e, i) => add('pier', block(BACK, C, Y1, spring, e * 2.05, e * half), [lintel, bodies[i][1]], 1, stone, [skin(trim, block(C, C + 0.15, 8, 11.6, e * 2.7, e * 3.8), block(C, C + 0.3, spring - 0.3, spring, e * 2.05, e * half))]))
  add('window', block(-0.4, 0.4, Y1, spring + 1.4, -2, 2), [lintel], 1, 0x6b4630, [skin(0x7fa0ad, ...[-1.35, 0, 1.35].flatMap((z) => [[7.6, 9.9], [10.3, 12.1], [12.5, z ? 13.2 : 13.7]].map(([y0, y1]) => block(0.4, 0.46, y0, y1, z - 0.52, z + 0.52))))])
  const crown = [-1, 1].map((e, i) => add('roof', join(head(big, Y3, 0, e, BACK, C), block(BACK, C, spring, Y3, e * 2.05, e * half)), [cheeks[i], bodies[i][2]], 1, stone, [
    skin(trim, ...big.slice(1).map(([w, y], k) => slab([[C, big[k][1], e * big[k][0]], [C, y, e * w], [C, y + 0.5 * (y - spring) / 2.05, e * (w * 1.25)], [C, big[k][1] + 0.5 * (big[k][1] - spring) / 2.05, e * big[k][0] * 1.25]], [0.28, 0, 0]))),
    skin(pale, slab([[C, 12.6, e * 4], [C, 15, e * 4], [C, 15, e * 1.9], [C, 14.2, e * 2.5]], [0.12, 0, 0]), extrude(regular(C + 0.2, e * 3.5, 0.24, 6), 12.7, 14.5, regular(C + 0.2, e * 3.4, 0.34, 6)))]))
  const cap = add('parapet', block(BACK, C, Y3 + 0.01, 20.1, -half, half), [...crown], 1, stone, [...entablature(new Face([C, -half], [C, half], [-30, 0]), 0, 2 * half, Y3), skin(trim, f.box(0.5, f.l - 0.5, 0, 0.12, 18.5, 19.4), f.box(0, f.l, 0, 0.35, 19.8, 20.1)),
    // Bat, shield and two seated figures.
    skin(iron, slab([[C - 0.6, 20.1, -0.8], [C - 0.6, 20.1, 0.8], [C - 0.6, 21.6, 0.95], [C - 0.6, 22.2, 0], [C - 0.6, 21.6, -0.95]], [0.35, 0, 0]), ...[-1, 1].map((e) => slab([[C - 0.5, 22.3, 0], [C - 0.5, 23.2, e * 1.2], [C - 0.5, 22.5, e * 1]], [0.15, 0, 0])), extrude(regular(C - 0.4, 0, 0.22, 6), 22.1, 23.2)),
    skin(0xc9a23f, block(C - 0.22, C - 0.16, 20.6, 21.5, -0.5, -0.3), block(C - 0.22, C - 0.16, 20.6, 21.5, -0.1, 0.1), block(C - 0.22, C - 0.16, 20.6, 21.5, 0.3, 0.5)),
    skin(pale, ...[-1, 1].flatMap((e) => [block(C - 1, C - 0.1, 20.1, 20.9, e * 1.5, e * 3), extrude(regular(C - 0.5, e * 2, 0.4, 7), 20.9, 21.9, regular(C - 0.5, e * 1.9, 0.33, 7)), extrude(regular(C - 0.5, e * 1.9, 0.24, 7), 21.9, 22.5)]))])
  // Curved balcony on paired columns, with the three flags.
  const oval: XZ[] = [[P - 0.1, -7], ...Array.from({ length: 15 }, (_, i): XZ => { const a = -Math.PI / 2 + (i / 14) * Math.PI; return [3.6 + 3.2 * Math.cos(a) ** 0.55, 7 * Math.sin(a)] }), [P - 0.1, 7]]
  const posts = [-3.65, -2.5, 2.5, 3.65].map((z) => add('column', join(extrude(regular(5.5, z, 0.42, 14), 0.7, 5.55, regular(5.5, z, 0.36, 14)), block(4.95, 6.05, 0.02, 0.7, z - 0.55, z + 0.55), block(4.98, 6.02, 5.55, 6, z - 0.52, z + 0.52)), [], 0, marble))
  const grow = (k: number) => oval.map(([x, z]): XZ => [x > P ? x + k : x, z + Math.sign(z) * k * Math.abs(z / 7)])
  const rail = grow(-0.25), flags: Skin[] = [[-0.75, [0xf0c430, 0xc22c33, 0xf0c430, 0xc22c33, 0xf0c430]], [0, [0xc22c33, 0xf2bf2b, 0xf2bf2b, 0xc22c33]], [0.75, [0x26418f]]].flatMap(([z, bands]) => {
    const at = (k: number): P3 => [2.6 + k * 1.1, 9.6 + k * 4.4, z as number], list = bands as number[], w = 0.95 / list.length
    return [skin(0x8c7a55, rod(at(0), at(1.05), 0.05)), ...list.map((color, i) => skin(color, slab([[3.55 - i * w * 0.2, 13.7 - i * 0.1, (z as number) - 0.45 + i * w], [3.55, 13.7 - i * 0.1, (z as number) - 0.45 + (i + 1) * w], [2.95, 10.4, (z as number) - 0.3 + (i + 1) * w * 0.7], [2.95, 10.4, (z as number) - 0.3 + i * w * 0.7]], [0.05, 0, 0])))]
  })
  add('balcony', join(extrude(grow(-0.35), 6.02, 6.5), extrude(oval, 6.5, 7.15)), posts, 2, trim, [skin(trim, extrude(grow(0.15), 6.85, 7.05), ...chain3(rail, 7.15, 0.15), ...chain3(rail, 8.1, 0.22)), skin(pale, ...rail.slice(1, -1).flatMap((p, i, l) => (i ? [0, 0.33, 0.66] : [0]).map((k) => { const q = l[Math.max(0, i - 1)]; return extrude(regular(mix(p[0], q[0], k), mix(p[1], q[1], k), 0.13, 6), 7.25, 8.1) }))), ...flags])

  // Clock tower: two stretches of shaft, clock stage, cornice and the iron belfry.
  const X = -4.6, R = 2.95, side = (r: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ f: new Face([X + dx * r - dz * r, dz * r + dx * r], [X + dx * r + dz * r, dz * r - dx * r], [X, 0]), y, dx, dz }))
  let below = add('pier', extrude(square(X, 0, R + 0.35), 20.12, 28), [cap, tops[0], tops[1]], 1, stone, side(R + 0.35, 0).flatMap(({ f: g }) => [skin(trim, g.box(0, g.l, 0, 0.2, 27.2, 27.6), g.box(0.9, g.l - 0.9, 0, 0.08, 23, 26.4))]))
  below = add('pier', extrude(square(X, 0, R), 28.02, 36.2), [below], 1, stone, side(R, 0).flatMap(({ f: g }) => { const u = g.l / 2; return [...opening(g, u, 0.62, 30.4, 32.9), skin(trim, ...gable(g, u, 1.35, 33.7, 1.05, 0.4), ...[-1.05, 1.05].map((k) => g.box(u + k - 0.16, u + k + 0.16, 0, 0.25, 30, 33.7)), g.box(u - 1.5, u + 1.5, 0, 0.85, 28.9, 29.2), ...balusters(g, u - 1.4, u + 1.4, 0.7, 29.2, 0.9), ...[-1, 1].map((k) => g.box(u + k - 0.2, u + k + 0.2, 0, 0.6, 28.2, 28.9)))] }))
  below = add('parapet', extrude(square(X, 0, R + 0.55), 36.22, 37), [below], 1, trim, side(R, 0).flatMap(({ f: g }) => [skin(pale, ...[0.5, g.l - 0.5].map((u) => g.box(u - 0.3, u + 0.3, 0, 0.5, 35.2, 36.3)))]))
  below = add('pier', extrude(square(X, 0, R - 0.1), 37.02, 43.5), [below], 1, stone, [...side(R - 0.1, 0).flatMap(({ f: g, dx, dz }) => {
    const o = R - 0.1, y = AJUNTAMENT.clock, u = g.l / 2, mark = (r: number, a: number): P3 => { const k = r * Math.sin(a); return [X + dx * (o + 0.32) - dz * k, y + r * Math.cos(a), dz * (o + 0.32) + dx * k] }
    return [skin(trim, disc(X + dx * (o + 0.1), y, dz * (o + 0.1), dx, dz, 1.85), g.box(0, g.l, 0, 0.18, 42.2, 42.5)), skin(0xc3d3d8, disc(X + dx * (o + 0.2), y, dz * (o + 0.2), dx, dz, 1.5)), skin(0xf6f3ea, disc(X + dx * (o + 0.24), y, dz * (o + 0.24), dx, dz, 0.95)),
      skin(0x23272a, ...Array.from({ length: 12 }, (_, i) => rod(mark(1.08, (i * Math.PI) / 6), mark(1.4, (i * Math.PI) / 6), 0.045)), rod(mark(0, 0), mark(0.75, 1.1), 0.07), rod(mark(0, 0), mark(1.15, -0.35), 0.05)),
      skin(pale, ...[0.4, g.l - 0.4].map((k) => join(g.box(k - 0.22, k + 0.22, 0, 0.42, 37.1, 38.4), g.box(k - 0.15, k + 0.15, 0, 0.32, 38.4, 41), g.box(k - 0.24, k + 0.24, 0, 0.44, 41, 41.8)))), skin(trim, bow(g, u, 1.7, 42.6, 1.3, 0.35))]
  })])
  below = add('parapet', join(extrude(square(X, 0, R + 0.35), 43.52, 44.1), extrude(square(X, 0, R + 0.6), 44.1, 44.45), extrude(square(X, 0, R), 44.45, AJUNTAMENT.stone)), [below], 1, trim, [skin(pale, ...square(X, 0, R - 0.1).map(([x, z]) => obelisk(x, z, 44.45, 2.8, 0.34)), ...side(R, 0).map(({ f: g }) => bow(g, g.l / 2, 1.3, 44.45, 1, 0.1)))])
  const cage: Solid[] = [], ribs: [number, number][] = [[2.35, 45], [2.35, 48.4], [2.15, 49.6], [1.6, 50.7], [0.95, 51.3], [0.95, 52.7], [0.5, 53.5], [0, 53.9]]
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI + Math.PI / 8; ribs.slice(1).forEach(([r, y], k) => cage.push(rod([X + ribs[k][0] * Math.cos(a), ribs[k][1], ribs[k][0] * Math.sin(a)], [X + r * Math.cos(a), y, r * Math.sin(a)], 0.075))) }
  for (const [r, y] of [[2.35, 46.6], [2.35, 48.4], [0.95, 51.4], [0.95, 52.7]]) cage.push(...chain3([...regular(X, 0, r, 8, Math.PI / 8), regular(X, 0, r, 8, Math.PI / 8)[0]], y, 0.08))
  cage.push(rod([X, 53.8, 0], [X, AJUNTAMENT.spire, 0], 0.05))
  const bell = (x: number, z: number, y: number, r: number) => extrude(regular(x, z, r, 10), y, y + r * 1.7, regular(x, z, r * 0.45, 10))
  m.add('roof', 'steel', join(...cage), [below], 1, { color: iron, skins: [skin(0x6d5a34, bell(X, 0, 47, 0.75), bell(X, 0, 51.6, 0.4), ...regular(X, 0, 1.35, 6).map(([x, z]) => bell(x, z, 45.9, 0.38)))] })

  // Round towers at both ends: three storeys, an octagon with pediments and a dome of glazed scales.
  for (const s of [-1, 1]) {
    const cx = -4.5, cz = s * 39.5, r = 4.5, n = 16, ring = (k: number) => regular(cx, cz, k, n, Math.PI / n), oct = (k: number) => regular(cx, cz, k, 8, Math.PI / 8)
    const faces = (l: XZ[]) => l.map((a, i) => new Face(a, l[(i + 1) % l.length], [cx, cz])).filter((g) => { const q = g.at(g.l / 2, 1, 0); return q[0] > cx - 1 || (q[2] - cz) * s > 0 })
    const outer = faces(ring(r)), every = outer.filter((_, i) => i % 2 === 0)
    const a = add('column', extrude(ring(r), 0.02, Y1 - 0.02), [], 0, base, [...outer.map((g) => joints(g, 0, g.l)), skin(trim, extrude(ring(r + 0.35), Y1 - 0.55, Y1 - 0.1)), skin(0xb5a68d, extrude(ring(r + 0.2), 0.02, 0.9)), ...every.map((g) => skin(dark, g.box(0.35, g.l - 0.35, 0, 0.1, 0.9, 4.8)))])
    const b = add('pier', extrude(ring(r), Y1, Y2 - 0.02), [a], 1, stone, [...every.flatMap((g) => [...opening(g, g.l / 2, 0.55, 8, 11), skin(trim, ...balusters(g, 0.1, g.l - 0.1, 0.25, Y1, 0.95))]), ...outer.map((g) => skin(trim, g.box(-0.18, 0.18, 0, 0.22, Y1, Y2)))])
    const c = add('pier', extrude(ring(r), Y2, Y3 - 0.02), [b], 1, stone, [...every.flatMap((g) => [skin(trim, archway(g, g.l / 2, 0.82, 14.3, 0.12), ...balusters(g, 0.2, g.l - 0.2, 0.15, Y2, 0.8)), skin(window, g.box(g.l / 2 - 0.58, g.l / 2 + 0.58, 0, 0.16, 12.9, 14.3), archway(g, g.l / 2, 0.58, 14.3, 0.16))]), ...outer.map((g) => skin(trim, g.box(-0.18, 0.18, 0, 0.22, Y2, 15.4))),
      skin(trim, extrude(ring(r + 0.25), 16.2, 16.5), extrude(ring(r + 0.5), 17.1, 17.4), extrude(ring(r + 0.85), 17.4, Y3))])
    const d = add('parapet', join(extrude(ring(r - 0.1), Y3, 18.5), extrude(oct(r - 0.2), 18.5, 20)), [c], 1, trim)
    const lantern = oct(r - 0.45), sides = lantern.map((p, i) => new Face(p, lantern[(i + 1) % 8], [cx, cz]))
    const e = add('pier', extrude(lantern, 20.02, 25.4), [d], 1, stone, sides.flatMap((g, i) => [skin(window, g.box(g.l / 2 - 0.6, g.l / 2 + 0.6, 0, 0.08, 20.4, 23.9)), skin(trim, ...[-0.85, 0.85].map((k) => g.box(g.l / 2 + k - 0.16, g.l / 2 + k + 0.16, 0, 0.3, 20.1, 24)), g.box(0, g.l, 0, 0.25, 24, 24.4), g.box(-0.1, g.l + 0.1, 0, 0.5, 25, 25.4), ...gable(g, g.l / 2, 1.35, 25.4, 1.25, 0.35)), skin(pale, extrude(regular(lantern[i][0], lantern[i][1], 0.3, 8), 25.4, 27, regular(lantern[i][0], lantern[i][1], 0.12, 8)))]))
    const profile: [number, number][] = Array.from({ length: 8 }, (_, i) => { const k = (i / 7) * 1.32; return [3.7 * Math.cos(k), 26.3 + 6.3 * Math.sin(k)] })
    const shell = join(extrude(regular(cx, cz, 3.9, 24), 25.42, 26.3), ...profile.slice(1).map(([q, y], i) => extrude(regular(cx, cz, profile[i][0], 24), profile[i][1], y, regular(cx, cz, q, 24))))
    const g = add('roof', shell, [e], 1, scales, [skin(trim, extrude(regular(cx, cz, 4, 24), 25.42, 26.2), ...lantern.flatMap((_, i) => { const w = (i / 8) * 2 * Math.PI; return profile.slice(1).map(([q, y], k) => rod([cx + (profile[k][0] + 0.03) * Math.cos(w), profile[k][1], cz + (profile[k][0] + 0.03) * Math.sin(w)], [cx + (q + 0.03) * Math.cos(w), y, cz + (q + 0.03) * Math.sin(w)], 0.17)) })),
      skin(0x945648, ...profile.slice(1, -1).map(([q, y]) => extrude(regular(cx, cz, q + 0.05, 24), y - 0.03, y + 0.03)))])
    add('roof', join(extrude(regular(cx, cz, 1.45, 8), 32.4, 33.1), ...regular(cx, cz, 1.05, 8).map(([x, z]) => extrude(regular(x, z, 0.17, 6), 33.1, 35.9)), extrude(regular(cx, cz, 1.4, 8), 35.9, 36.4)), [g], 1, trim, [skin(dark, extrude(regular(cx, cz, 0.72, 8), 33.1, 35.9)), skin(scales, extrude(regular(cx, cz, 1.2, 8), 36.4, 38.1, regular(cx, cz, 0.22, 8))), skin(iron, extrude(regular(cx, cz, 0.24, 6), 38.1, 38.5), rod([cx, 38.4, cz], [cx, AJUNTAMENT.domes, cz], 0.05))])
  }

  rear(m, inner)
  // One course of wall in two is crushed when it fails, so that the building comes down.
  for (const p of m.parts) p.crumbles = (p.kind === 'pier' || p.kind === 'column') && [[1, 4.5], [13, 17], [19, 21], [26, 33], [22, 23]].some(([a, b]) => p.pos.y > a && p.pos.y < b)
  return m.parts
}

/** Older blocks behind the façade: the school of 1758-1763, around its courtyards. */
function rear(m: Model, inner: Record<number, number[]>) {
  const Y = [0.02, 6, 11.4, 16.4]
  type Wall = { color: number; roof: 'tile' | 'flat' | 'glass' }
  function storey(a: XZ, b: XZ, deep: number, level: number, supports: number[], color: number) {
    const f = new Face(a, b, side(a, b, -1)), y0 = Y[level], y1 = Y[level + 1] - 0.03, l = f.l, count = Math.max(1, Math.floor(l / 3.7)), skins: Skin[] = []
    const back = new Face(f2(f, 0, -deep), f2(f, l, -deep), a)
    for (let i = 0; i < count; i++) for (const g of [f, back]) {
      const u = ((i + 0.5) * l) / count, top = y1 - (level ? 1.4 : 1.1)
      skins.push(...opening(g, u, 0.62, y0 + (level ? 0.7 : 1.5), top).slice(0, 2))
      if (level === 1 && g === f) skins.push(skin(0x8f8574, g.box(u - 1, u + 1, 0, 0.7, y0 + 0.35, y0 + 0.5)), skin(iron, g.box(u - 1, u + 1, 0.62, 0.68, y0 + 1.35, y0 + 1.42), ...[0, 1, 2, 3, 4, 5].map((k) => g.box(u - 0.98 + k * 0.38, u - 0.94 + k * 0.38, 0.62, 0.67, y0 + 0.5, y0 + 1.35))))
    }
    skins.push(skin(trim, f.box(0, l, 0, level === 2 ? 0.5 : 0.18, y1 - 0.35, y1)))
    if (!level) skins.push(skin(0xb5a68d, f.box(0, l, 0, 0.1, 0.02, 1.1)))
    const p = (u: number, o: number) => f2(f, u, o)
    return m.add(level ? 'pier' : 'column', 'concrete', extrude([p(0.01, 0), p(l - 0.01, 0), p(l - 0.01, -deep), p(0.01, -deep)], y0, y1), supports, supports.length ? 1 : 0, { color, skins })
  }
  const f2 = (f: Face, u: number, o: number): XZ => { const [x, , z] = f.at(u, o, 0); return [x, z] }
  const side = (a: XZ, b: XZ, s: number): XZ => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (s * (b[1] - a[1])) / l, a[1] - (s * (b[0] - a[0])) / l] }
  function wing(a: XZ, b: XZ, deep: number, pieces: number, { color, roof }: Wall, levels = 3) {
    for (let i = 0; i < pieces; i++) {
      const p: XZ = [mix(a[0], b[0], i / pieces), mix(a[1], b[1], i / pieces)], q: XZ = [mix(a[0], b[0], (i + 1) / pieces), mix(a[1], b[1], (i + 1) / pieces)]
      let below: number[] = []
      for (let k = 0; k < levels; k++) below = [storey(p, q, deep, k, below, color)]
      const f = new Face(p, q, side(p, q, -1)), y = Y[levels], at = (u: number, o: number) => f2(f, u, o), l = f.l
      const slope = extrude([at(0, 0.4), at(l, 0.4), at(l, -deep - 0.4), at(0, -deep - 0.4)], y + 0.3, y + 2.6, [at(0, -deep / 2 + 0.2), at(l, -deep / 2 + 0.2), at(l, -deep / 2 - 0.2), at(0, -deep / 2 - 0.2)])
      m.add('parapet', 'plaster', extrude([at(0.01, 0.1), at(l - 0.01, 0.1), at(l - 0.01, -deep), at(0.01, -deep)], y, y + 0.3), below, 1, { color: roof === 'tile' ? trim : 0xb87a5e, skins: roof === 'tile' ? [skin(tile, slope)] : roof === 'glass' ? [skin(skylight, extrude([at(0.6, -2.5), at(l - 0.6, -2.5), at(l - 0.6, 2.5 - deep), at(0.6, 2.5 - deep)], y + 0.3, y + 1.8, [at(0.6, -deep / 2 + 0.3), at(l - 0.6, -deep / 2 + 0.3), at(l - 0.6, -deep / 2 - 0.3), at(0.6, -deep / 2 - 0.3)])), skin(trim, ...[0, 0.33, 0.67, 1].map((k) => { const u = 0.6 + k * (l - 1.2); const [x0, z0] = at(u, -2.5), [x1, z1] = at(u, -deep / 2); return rod([x0, y + 0.35, z0], [x1, y + 1.85, z1], 0.07) }))] : [skin(trim, f.box(0, l, -0.25, 0.1, y + 0.3, y + 1.1))] })
    }
  }
  wing([-13.6, 42.2], [-68, 23.6], 11, 4, { color: plaster, roof: 'tile' })
  wing([-39, -61], [-13.6, -44.8], 11, 2, { color: plaster, roof: 'glass' })
  wing([-81, 17.5], [-51, -64.6], 11.5, 6, { color: plaster, roof: 'tile' })
  wing([-51, -28], [-24.5, -28], 13, 3, { color: 0xd9c8a4, roof: 'tile' })
  // Halls behind the façade: the staircase under its glass roof and the ballroom.
  const hall = (z0: number, z1: number, top: number, roof: number, held: number[]) => {
    const a = m.add('column', 'concrete', block(-23, -12.05, 0.02, 7, z0, z1), [], 0, { color: 0xd9cbb0 })
    const b = m.add('pier', 'concrete', block(-23, -12.05, 7.02, top, z0, z1), [a, ...held], 1, { color: 0xd9cbb0, skins: [skin(window, ...Array.from({ length: Math.floor((z1 - z0) / 3.5) }, (_, i) => block(-23.06, -22.9, 8.5, 12, z0 + 1.6 + i * 3.5, z0 + 3 + i * 3.5)))] })
    m.add('roof', 'plaster', extrude([[-23.3, z0 - 0.2], [-12.05, z0 - 0.2], [-12.05, z1 + 0.2], [-23.3, z1 + 0.2]], top + 0.02, top + 3.2, [[-18.2, z0 + 3.5], [-17, z0 + 3.5], [-17, z1 - 3.5], [-18.2, z1 - 3.5]]), [b], 1, { color: roof })
  }
  hall(-6.2, 6.2, 17, skylight, [])
  hall(12, 36.5, 16, 0x9c7a5c, [inner[1][1]])
  hall(-22, -6.6, 11, 0xb87a5e, [inner[-1][1]])
  // Council chamber: half a drum towards the courtyard.
  const wedge: number[] = [], C: XZ = [-25, 5]
  for (let i = 0; i < 6; i++) {
    const p = (r: number, k: number): XZ => { const a = Math.PI / 2 + ((i + k) / 6) * Math.PI; return [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)] }
    wedge.push(m.add('column', 'concrete', extrude([p(13, 0.004), p(13, 0.5), p(13, 0.996), p(9.5, 0.996), p(9.5, 0.004)], 0.02, 10), [], 0, { color: 0xd9c8a4, skins: [skin(window, extrude([p(13.06, 0.4), p(13.06, 0.6), p(12.9, 0.6), p(12.9, 0.4)], 5, 8.4))] }))
  }
  const half = (r: number): XZ[] => Array.from({ length: 13 }, (_, i): XZ => { const a = Math.PI / 2 + (i / 12) * Math.PI; return [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)] })
  m.add('roof', 'plaster', extrude(half(13.3), 10.02, 12.6, half(5)), wedge, 3, { color: 0xb96f52, skins: [skin(skylight, block(-29.3, -25.2, 12.6, 13.6, 1.5, 8.5))] })
}
/** Level ring of bars. */
const chain3 = (l: XZ[], y: number, r: number) => l.slice(1).map((p, i) => rod(lift(l[i], y), lift(p, y), r))
/** Upright disc that faces (dx, dz). */
function disc(x: number, y: number, z: number, dx: number, dz: number, r: number): Solid {
  const n = 24, s = extrude(regular(0, 0, r, n), -0.06, 0.06), out: number[] = []
  for (let i = 0; i < s.vertices.length; i += 3) {
    const [u, v, w] = s.vertices.slice(i, i + 3)
    // Turn the vertical axis of the prism towards the viewer, without mirroring it.
    out.push(x + dx * v + dz * u, y - w, z + dz * v - dx * u)
  }
  return { vertices: out, indices: s.indices }
}
function rod(a: P3, b: P3, r: number): Solid {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map((v) => v / l), side = Math.abs(t[1]) > 0.99 ? [1, 0, 0] : [t[2], 0, -t[0]], k = Math.hypot(...side)
  const u = side.map((v) => v / k), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
  const s = block(-r, r, 0, l, -r, r), out: number[] = []
  for (let i = 0; i < s.vertices.length; i += 3) for (let c = 0; c < 3; c++) out.push(a[c] + u[c] * s.vertices[i] + t[c] * s.vertices[i + 1] - w[c] * s.vertices[i + 2])
  return { vertices: out, indices: s.indices }
}
export const ajuntamentSite: Site = {
  rig: { ...HEAVY, travel: 40, startCable: 38, top: 60, reach: 28, machineX: 36, maxCable: 57 },
  shock: 8,
  view: { distance: 122, height: 16, ahead: 50, roof: 46, halfWidth: 46, azimuth: 1.25 },
  generate: generateAjuntament,
}
