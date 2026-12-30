import type { XY } from './projection.ts'

/** Metres along a road and level above the streets; below them it is negative. */
export type Knot = XY
/**
 * Longitudinal profile of a road: straight grades joined by parabolas, as roads are
 * built, so that neither the level nor the slope ever jumps. It knows nothing of
 * tunnels: a flyover is the same with positive levels.
 */
export class Profile {
  readonly knots: Knot[]
  private bends: { s: number; y: number; h: number; before: number; after: number }[] = []
  /** `blend` is the most that each parabola takes at either side of its knot. */
  constructor(knots: Knot[], blend = 14) {
    if (knots.length < 2 || knots.some((k, i) => i > 0 && k[0] <= knots[i - 1][0])) throw Error('Perfil sin orden')
    this.knots = knots
    for (let i = 1; i < knots.length - 1; i++) {
      const [a, b, c] = [knots[i - 1], knots[i], knots[i + 1]]
      this.bends.push({ s: b[0], y: b[1], h: Math.min(blend, (b[0] - a[0]) / 2, (c[0] - b[0]) / 2), before: (b[1] - a[1]) / (b[0] - a[0]), after: (c[1] - b[1]) / (c[0] - b[0]) })
    }
  }
  private bend(s: number) { return this.bends.find((b) => Math.abs(s - b.s) < b.h) }
  private leg(s: number) {
    const k = this.knots
    let i = 1
    while (i < k.length - 1 && s > k[i][0]) i++
    return [k[i - 1], k[i]]
  }
  /** Level at a distance. Beyond the ends it stays as it was there. */
  y(s: number) {
    const b = this.bend(s)
    if (b) return b.y + b.before * (s - b.s) + ((b.after - b.before) * (s - b.s + b.h) ** 2) / (4 * b.h)
    const [p, q] = this.leg(s), t = Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0])))
    return p[1] + (q[1] - p[1]) * t
  }
  /** Metres climbed by each metre run. */
  grade(s: number) {
    if (s < this.knots[0][0] || s > this.knots.at(-1)![0]) return 0
    const b = this.bend(s)
    if (b) return b.before + ((b.after - b.before) * (s - b.s + b.h)) / (2 * b.h)
    const [p, q] = this.leg(s)
    return (q[1] - p[1]) / (q[0] - p[0])
  }
  get steepest() { return Math.max(...this.knots.slice(1).map((k, i) => Math.abs((k[1] - this.knots[i][1]) / (k[0] - this.knots[i][0])))) }
}

/** Room that a road needs above it before another one, or a street, can cross without touching it. */
export const APART = 2.5
/** Whether two things at these levels are on different roads although they share a place on the map. */
export const apart = (a: number, b: number) => Math.abs(a - b) > APART

/** What the tags of OpenStreetMap say about the level of a road. Absent ones stay undefined: nothing is made up here. */
export type Tagged = { level: number; tunnel: boolean; bridge: boolean; incline?: 'up' | 'down' | number; lanes?: number; width?: number; clearance?: number }
export function tagged(t: Record<string, string>): Tagged {
  const number = (v?: string) => { const n = parseFloat(v ?? ''); return Number.isFinite(n) ? n : undefined }
  const tunnel = !!t.tunnel && t.tunnel !== 'no' && t.tunnel !== 'building_passage', bridge = !!t.bridge && t.bridge !== 'no'
  return {
    tunnel, bridge, level: number(t.layer) ?? (tunnel ? -1 : bridge ? 1 : 0),
    incline: t.incline === 'up' || t.incline === 'down' ? t.incline : number(t.incline),
    lanes: number(t.lanes), width: number(t.width), clearance: number(t.maxheight),
  }
}
