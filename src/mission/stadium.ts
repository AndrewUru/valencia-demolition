import type { Part } from '../physics/structure.ts'
import { bars, box, extrude, mix, mix3, Model, plate, regular, sweep, type P3 } from './solid.ts'

/** Closed curve around the middle of a stadium, by angle: half depth, half length and squareness. */
export type Curve = { depth: number; length: number; power: number }
const on = ({ depth, length, power }: Curve, a: number): [number, number] => {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / power
  return [Math.sign(c) * Math.abs(c) ** e * depth, Math.sign(s) * Math.abs(s) ** e * length]
}
export type Tier = {
  /** Share of the way from the pitch to the façade, and height, at both ends. */
  from: [number, number]; to: [number, number]
  rows: number; seats: (sector: number) => number; line: number
}
export type Stadium = {
  /** Middle of the pitch in the working frame. */
  at: [number, number]; sectors: number; inner: Curve; outer: Curve
  tiers: Tier[]
  frame: { color: number; top: number; r: [number, number] }
  facade: { y0: number; y1: number; color: (sector: number, band: number) => number; glass?: boolean; line: number; bars: number }[]
}

/** Bowl made of radial frames, tiers and façade bands, each sector resting on its two frames. */
export function bowl(m: Model, s: Stadium) {
  const step = (2 * Math.PI) / s.sectors
  /** t goes from the edge of the pitch, 0, to the façade, 1. */
  const at = (a: number, t: number, y: number): P3 => {
    const p = on(s.inner, a), q = on(s.outer, a)
    return [s.at[0] + mix(p[0], q[0], t), y, s.at[1] + mix(p[1], q[1], t)]
  }
  // Angles spaced evenly along the façade rather than around the centre.
  const fine = Array.from({ length: 721 }, (_, i) => (i / 720) * 2 * Math.PI), run = [0]
  for (let i = 1; i < fine.length; i++) { const p = at(fine[i - 1], 1, 0), q = at(fine[i], 1, 0); run.push(run[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])) }
  const angle = (k: number) => {
    const want = ((((k * step) / (2 * Math.PI)) % 1) + 1) % 1 * run[720], i = Math.max(1, run.findIndex((v) => v >= want))
    return mix(fine[i - 1], fine[i], (want - run[i - 1]) / (run[i] - run[i - 1] || 1)) + 2 * Math.PI * Math.floor((k * step) / (2 * Math.PI))
  }
  const frames = Array.from({ length: s.sectors }, (_, k) => {
    const a = angle(k)
    return m.add('column', 'concrete', sweep((t) => at(a, 0.965, 0.02 + (s.frame.top - 0.02) * t), (t) => [mix(...s.frame.r, t), mix(...s.frame.r, t) * 1.6], 1), [], 0, {
      color: s.frame.color,
      // Sloping beam under the upper tier.
      lines: [{ a: at(a, 0.95, s.tiers.at(-1)!.to[1] - 1.5), b: at(a, s.tiers.at(-1)!.from[0] + 0.04, s.tiers.at(-1)!.from[1] - 1.4), r: 1 },
        { a: at(a, 0.95, 4), b: at(a, s.tiers.at(-1)!.from[0] + 0.1, s.tiers.at(-1)!.from[1] - 1), r: 0.9 }],
      lineColor: s.frame.color,
    })
  })
  const sector = (k: number) => [angle(k + 0.012), angle(k + 0.988)]
  const upper: number[] = []
  for (let k = 0; k < s.sectors; k++) {
    const [a0, a1] = sector(k), pair = [frames[k], frames[(k + 1) % s.sectors]]
    s.tiers.forEach((tier, n) => {
      const slope = (u: number, v: number) => at(mix(a1, a0, u), mix(tier.from[0], tier.to[0], v), mix(tier.from[1], tier.to[1], v))
      const id = m.add('floor', 'concrete', plate(slope, 0.8, 2, 1), n ? pair : [], n ? 1 : 0, {
        color: tier.seats(k), lineColor: tier.line,
        lines: [
          ...Array.from({ length: tier.rows }, (_, i) => bars((t) => { const p = slope(t, (i + 0.5) / tier.rows); return [p[0], p[1] + 0.12, p[2]] }, 0.3, 2)).flat(),
          ...bars((t) => { const p = slope(0.5, t); return [p[0], p[1] + 0.2, p[2]] }, 1.1, 1),
        ],
      })
      if (n === s.tiers.length - 1) upper.push(id)
    })
    s.facade.forEach((f, n) => {
      const wall = (u: number, v: number) => at(mix(a1, a0, u), 1, mix(f.y0, f.y1, v))
      m.add('window', f.glass ? 'glass' : 'concrete', plate(wall, 0.5, 2, 1), n || f.y0 > 1 ? pair : [], n || f.y0 > 1 ? 1 : 0, {
        color: f.color(k, n), glass: f.glass, lineColor: f.line,
        lines: Array.from({ length: f.bars }, (_, i) => bars((t) => wall((i + 0.5) / f.bars, t), 0.45, 1)).flat(),
      })
    })
  }
  return { at, angle, sector, frames, upper }
}
/** Grass with its markings. It is ground: drawn with the landmark, but no target. */
export function pitch([x, z]: [number, number], alongZ = true) {
  const place = (u: number, v: number): P3 => (alongZ ? [x + v, 0.16, z + u] : [x + u, 0.16, z + v])
  const line = (a: [number, number], b: [number, number]) => ({ a: place(...a), b: place(...b), r: 0.14 })
  const rect = (u0: number, u1: number, v: number) => [line([u0, -v], [u1, -v]), line([u0, v], [u1, v]), line([u0, -v], [u0, v]), line([u1, -v], [u1, v])]
  const round = Array.from({ length: 24 }, (_, i) => {
    const p = (k: number): [number, number] => [9.15 * Math.cos((k * Math.PI) / 12), 9.15 * Math.sin((k * Math.PI) / 12)]
    return line(p(i), p(i + 1))
  })
  const field = (u0: number, u1: number, y: number) => alongZ ? box(x - 36, x + 36, 0.02, y, z + u0, z + u1) : box(x + u0, x + u1, 0.02, y, z - 36, z + 36)
  const m = new Model()
  m.add('floor', 'plaster', field(-55, 55, 0.12), [], 0, {
    color: 0x4e8a3c,
    skins: Array.from({ length: 10 }, (_, i) => ({ color: i % 2 ? 0x4e8a3c : 0x5c9a46, solid: field(-52.5 + i * 10.5, -42 + i * 10.5, 0.14) })),
    lines: [...rect(-52.5, 52.5, 34), line([0, -34], [0, 34]), ...rect(-52.5, -36, 20.2), ...rect(36, 52.5, 20.2), ...rect(-52.5, -47, 9.2), ...rect(47, 52.5, 9.2), ...round],
    lineColor: 0xf3f4ec,
  })
  return m.parts
}
export { bars, box, extrude, mix, mix3, Model, plate, regular, sweep }
export type { P3, Part }
