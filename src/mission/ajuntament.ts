import type { Part, Solid } from '../physics/structure.ts'
import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { box, extrude, join, mix, Model, regular, type Look, type P3 } from './solid.ts'

/**
 * Ajuntament de València. The trapezoidal block, its courtyards and the
 * projecting centre follow OpenStreetMap; the façade measures the published 88 m
 * and has five mapped levels. Heights of towers and domes are estimates.
 */
export const AJUNTAMENT = { facade: 88, storeys: [0.02, 7, 14, 20], cornice: 22, clock: 45 } as const
/** Local +x looks over the square. */
export const ajuntamentFrame: Frame = facing([-2457, 208], [-2534.6, 271])
type XZ = [number, number]
const stone = 0xe6dcc6, base = 0xcdc1a8, trim = 0xf5efe0, window = 0x3f4d55, tile = 0xb4694c, slate = 0x5f7484

export function generateAjuntament(): Part[] {
  const m = new Model()
  const Y = AJUNTAMENT.storeys
  /** One storey of a stretch of wing between a and b; the outer face looks to the right of a → b. */
  function block(a: XZ, b: XZ, deep: number, storey: number, supports: number[], spacing = 3.7) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: XZ = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: XZ = [t[1], -t[0]]
    const at = (u: number, out: number): XZ => [a[0] + t[0] * u + n[0] * out, a[1] + t[1] * u + n[1] * out]
    const y0 = Y[storey], y1 = Y[storey + 1] - 0.04, h = y1 - y0
    const count = Math.max(1, Math.floor(l / spacing)), skins: NonNullable<Look['skins']> = [], lines: Look['lines'] = []
    const panel = (u0: number, u1: number, o0: number, o1: number, z0: number, z1: number, color: number) =>
      skins.push({ color, solid: extrude([at(u0, o0), at(u1, o0), at(u1, o1), at(u0, o1)], z0, z1) })
    for (let i = 0; i < count; i++) {
      const u = ((i + 0.5) * l) / count, w = storey === 1 ? 0.85 : 0.75, low = y0 + (storey === 0 ? 1 : 0.9), top = y1 - (storey === 1 ? 1.9 : 1.5)
      // Both faces have windows: the inner one looks into a courtyard.
      for (const o of [0, -deep]) {
        const s = o ? -1 : 1
        panel(u - w - 0.28, u + w + 0.28, o, o + 0.12 * s, low - 0.25, top + 0.3, trim)
        panel(u - w, u + w, o, o + 0.18 * s, low, top, window)
        panel(u - 0.06, u + 0.06, o, o + 0.24 * s, low, top, trim)
      }
      if (storey === 1) {
        // Pediments and balconies on the main floor.
        panel(u - 1.35, u + 1.35, 0, 0.5, top + 0.45, top + 0.75, trim)
        panel(u - 1.3, u + 1.3, 0, 0.85, low - 0.5, low - 0.25, trim)
        lines.push({ a: [...lift(at(u - 1.25, 0.8), low + 0.65)], b: [...lift(at(u + 1.25, 0.8), low + 0.65)], r: 0.09 })
      }
    }
    if (storey === 0) for (let j = 1; j < 6; j++) panel(0, l, 0, 0.05, y0 + (h * j) / 6, y0 + (h * j) / 6 + 0.08, 0xb3a78f)
    panel(0, l, 0, 0.35, y1 - 0.4, y1, trim)
    return m.add(storey ? 'pier' : 'column', storey ? 'brick' : 'concrete', extrude([at(0, 0), at(l, 0), at(l, -deep), at(0, -deep)], y0, y1), supports, supports.length ? 1 : 0,
      { color: storey ? stone : base, skins, lines, lineColor: 0x32383b })
  }
  const lift = ([x, z]: XZ, y: number): P3 => [x, y, z]
  /** Cornice with balustrade and a low tiled roof. */
  function roof(a: XZ, b: XZ, deep: number, support: number, pitched: boolean) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: XZ = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: XZ = [t[1], -t[0]]
    const at = (u: number, out: number): XZ => [a[0] + t[0] * u + n[0] * out, a[1] + t[1] * u + n[1] * out], y = Y[3]
    const skins: NonNullable<Look['skins']> = []
    if (pitched) skins.push({ color: tile, solid: extrude([at(0, -1.2), at(l, -1.2), at(l, 1.2 - deep), at(0, 1.2 - deep)], y + 0.7, y + 3, [at(0, -deep / 2 + 0.3), at(l, -deep / 2 + 0.3), at(l, -deep / 2 - 0.3), at(0, -deep / 2 - 0.3)]) })
    const count = Math.round(l / 0.9), lines: Look['lines'] = Array.from({ length: count }, (_, i) => ({ a: lift(at(((i + 0.5) * l) / count, 0.35), y + 0.7), b: lift(at(((i + 0.5) * l) / count, 0.35), y + 1.75), r: 0.2 }))
    lines.push({ a: lift(at(0, 0.35), y + 1.85), b: lift(at(l, 0.35), y + 1.85), r: 0.35 })
    return m.add('parapet', 'plaster', extrude([at(0, 0.7), at(l, 0.7), at(l, -deep), at(0, -deep)], y, y + 0.7), [support], 1, { color: trim, skins, lines, lineColor: trim })
  }
  function wing(a: XZ, b: XZ, deep: number, pieces: number, pitched = true) {
    const point = (t: number): XZ => [mix(a[0], b[0], t), mix(a[1], b[1], t)], gap = 0.0008
    const columns: number[][] = []
    for (let i = 0; i < pieces; i++) {
      const p = point(i / pieces + gap), q = point((i + 1) / pieces - gap), stack: number[] = []
      for (let s = 0; s < 3; s++) stack.push(block(p, q, deep, s, stack.length ? [stack[s - 1]] : []))
      stack.push(roof(p, q, deep, stack[2], pitched))
      columns.push(stack)
    }
    return columns
  }
  // Outer faces look to the right of each stretch: the square is at +x, so the front runs towards -z... +z.
  wing([-0.5, 13], [-0.5, 34], 13, 3)
  wing([-0.5, -34], [-0.5, -13.8], 13, 3)
  const centre = wing([3.2, -13.5], [3.2, 12.7], 16.5, 3, false)
  // Curved ends, side wings along the streets, back wing and the one between courtyards.
  const corners = [wing([-0.7, 34.2], [-0.7, 43.6], 13.2, 1, false)[0], wing([-0.7, -44], [-0.7, -34.2], 13.2, 1, false)[0]]
  wing([-14.4, 40.6], [-68, 22.4], 11, 4)
  wing([-39, -60.6], [-14.4, -50], 11, 2)
  wing([-81, 17.5], [-50, -64.6], 11.5, 6)
  wing([-15.5, 6], [-64, 6], 10, 4)
  wing([-52, -20.5], [-15.5, -6.6], 9, 3)

  // Portico of the main entrance with paired columns and the large balcony.
  const posts = [-7.6, -2.6, 2, 7].map((z) => m.add('column', 'concrete', join(extrude(regular(5.2, z, 0.55, 12), 0.7, 6.3), box(4.4, 6, 0.02, 0.7, z - 0.8, z + 0.8), box(4.4, 6, 6.3, 6.95, z - 0.8, z + 0.8)), [], 0, { color: trim }))
  m.add('balcony', 'concrete', box(3.3, 6.2, 7, 7.5, -9.4, 8.8), posts, 2, {
    color: trim, lineColor: trim,
    lines: [{ a: [6, 8.6, -9.3], b: [6, 8.6, 8.7], r: 0.3 }, ...Array.from({ length: 24 }, (_, i): { a: P3; b: P3; r: number } => ({ a: [6, 7.5, -9 + i * 0.77], b: [6, 8.5, -9 + i * 0.77], r: 0.2 }))],
  })
  const statues = [-8, -3, 2.2, 7.2].map((z) => join(extrude(regular(4.3, z, 0.5, 8), 20.8, 21.6), extrude(regular(4.3, z, 0.38, 8), 21.6, 23.6, regular(4.3, z, 0.22, 8))))
  m.add('parapet', 'plaster', join(box(2.6, 4.9, 20.72, 20.85, -10, 9.2), ...statues), centre.map((c) => c[3]), 1, { color: trim })

  // Clock tower: square shaft, clock stage and an open belfry of iron.
  const z = -0.4, x = -5.6, square = (r: number): XZ[] => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]
  let below = m.add('pier', 'brick', extrude(square(4), 20.75, 27), centre.map((c) => c[2]), 2, { color: stone, skins: faces(x, z, 4, 22, 25.8, 1, window) })
  const dial: NonNullable<Look['skins']> = []
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const disc = (r: number, o: number, color: number) => dial.push({ color, solid: slab(x + dx * o, 31, z + dz * o, dx, dz, r) })
    disc(2.35, 3.72, 0x9d8c62); disc(2, 3.8, 0xf7f4ea)
    const across = (u: number): XZ => [x + dx * 3.96 - dz * u, z + dz * 3.96 + dx * u]
    const hand = (u: number, y: number): P3 => { const p = across(u); return [p[0], 31 + y, p[1]] }
    dial.push({ color: 0x23272a, solid: rod(hand(0, 0), hand(1.1, 0.9), 0.14) }, { color: 0x23272a, solid: rod(hand(0, 0), hand(-0.35, 1.6), 0.11) })
  }
  below = m.add('pier', 'brick', extrude(square(3.6), 27.05, 34.6), [below], 1, { color: trim, skins: dial })
  below = m.add('parapet', 'plaster', extrude(square(4.2), 34.65, 35.5), [below], 1, { color: trim })
  const iron = 0x4c5b5c
  below = m.add('column', 'steel', join(...square(2.4).map(([u, v]) => extrude(regular(u, v, 0.24, 8), 35.55, 39.6)), box(x - 2.8, x + 2.8, 39.6, 39.95, z - 2.8, z + 2.8)), [below], 1, {
    color: iron, skins: [{ color: 0x9a7a3b, solid: extrude(regular(x, z, 0.95, 12), 36.8, 38.6, regular(x, z, 0.5, 12)) }],
  })
  m.add('roof', 'steel', dome(x, z, 2.5, 40, 2.9, 12, AJUNTAMENT.clock), [below], 1, { color: iron })

  // Domed towers at both ends of the façade.
  for (const [stack, s] of [[corners[0], 1], [corners[1], -1]] as const) {
    const u = -6.8, v = s * 38.9
    const drum = m.add('pier', 'brick', extrude(regular(u, v, 4.7, 8, Math.PI / 8), 20.75, 26), [stack[2]], 1, {
      color: stone, skins: [{ color: trim, solid: extrude(regular(u, v, 5.1, 8, Math.PI / 8), 25.4, 26) }, ...faces(u, v, 4.42, 21.8, 24.8, 0.9, window)],
    })
    const cap = m.add('roof', 'steel', dome(u, v, 4.6, 26.05, 4.8, 16), [drum], 1, { color: slate })
    m.add('roof', 'plaster', join(extrude(regular(u, v, 0.9, 8), 30.9, 32.8), extrude(regular(u, v, 1.05, 8), 32.8, 35, regular(u, v, 0.08, 8))), [cap], 1, { color: trim })
  }
  return m.parts
}
/** Windows on the four sides of a tower. */
function faces(x: number, z: number, r: number, y0: number, y1: number, w: number, color: number) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => {
    const p = (u: number, o: number): XZ => [x + dx * o - dz * u, z + dz * o + dx * u]
    return { color, solid: extrude([p(-w, r - 0.3), p(w, r - 0.3), p(w, r + 0.08), p(-w, r + 0.08)], y0, y1) }
  })
}
function dome(x: number, z: number, r: number, y: number, h: number, n: number, tip?: number): Solid {
  const steps = 4, at = (i: number): [number, number] => { const a = (i / steps) * 1.45; return [r * Math.cos(a), y + h * Math.sin(a)] }
  const list = Array.from({ length: steps }, (_, i) => { const [a, b] = [at(i), at(i + 1)]; return extrude(regular(x, z, a[0], n), a[1], b[1], regular(x, z, b[0], n)) })
  if (tip) list.push(extrude(regular(x, z, 0.16, 6), at(steps)[1], tip, regular(x, z, 0.04, 6)))
  return join(...list)
}
/** Upright disc that faces (dx, dz). */
function slab(x: number, y: number, z: number, dx: number, dz: number, r: number): Solid {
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
  const s = box(-r, r, 0, l, -r, r), out: number[] = []
  for (let i = 0; i < s.vertices.length; i += 3) for (let c = 0; c < 3; c++) out.push(a[c] + u[c] * s.vertices[i] + t[c] * s.vertices[i + 1] - w[c] * s.vertices[i + 2])
  return { vertices: out, indices: s.indices }
}
export const ajuntamentSite: Site = {
  rig: { ...HEAVY, travel: 40, startCable: 38, top: 60, reach: 28, machineX: 36, maxCable: 57 },
  shock: 7,
  view: { distance: 122, height: 16, ahead: 50, roof: 48, halfWidth: 46, azimuth: 1.25 },
  generate: generateAjuntament,
}
