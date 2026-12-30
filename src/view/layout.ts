import type { Block } from '../geo/city.ts'

const noise = (n: number) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v) }
const fract = (n: number) => n - Math.floor(n)
/** Number of each block from 0 to 1, in steps that survive the trip to the graphics card. */
export const numberOf = (b: Block) => Math.round(noise(b.seed) * 4096) / 4096
/** How a block is divided into floors and windows. The shader of the walls does the same sums. */
export function layout(b: Block) {
  const own = numberOf(b), tall = b.height - (b.base ?? 0), ground = tall > 7 ? 3.9 : 0
  const modern = own >= 0.58 && tall >= 18
  return {
    own, tall, ground, modern, floors: Math.max(1, Math.floor((tall - ground) / 3.15)),
    level: Math.max(2.7, (tall - ground) / Math.max(1, Math.floor((tall - ground) / 3.15))), cell: 2.6 + fract(own * 7.31) * 1.3,
    narrow: modern ? 0.14 : 0.24 + 0.09 * fract(own * 3.7), balcony: !modern && fract(own * 9.7) >= 0.48, shops: own >= 0.32 && ground > 0,
  }
}
/** One piece on a wall: its place, its turn and its size along the wall. */
export type Piece = { x: number; y: number; z: number; yaw: number; w: number; tone: number }
export const KINDS = ['balcony', 'slab', 'ledge', 'awning', 'blind', 'cooler', 'lintel', 'brise', 'sign'] as const
export type Kind = typeof KINDS[number]
export const awnings = [0x2f6b52, 0x9c3b30, 0xd9c08a, 0x2d4f78, 0xc77b38, 0xe8e0cf], blinds = [0x5d7a52, 0x7a5c40, 0x4a6a7a, 0xb9ad94, 0x8a4038]

/** What stands out of the walls of a block, for those that face open ground. */
export function pieces(b: Block, open: (x: number, z: number) => boolean) {
  const out = {} as Record<Kind, Piece[]>, l = layout(b), base = b.base ?? 0, n = b.ring.length
  for (const k of KINDS) out[k] = []
  for (let i = 0; i < n; i++) {
    const p = b.ring[i], q = b.ring[(i + 1) % n], long = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (long < 2.6) continue
    const ux = (q[0] - p[0]) / long, uz = (q[1] - p[1]) / long, ox = uz, oz = -ux, yaw = Math.atan2(-uz, ux)
    if (!open((p[0] + q[0]) / 2 + ox * 1.4, (p[1] + q[1]) / 2 + oz * 1.4)) continue
    const at = (t: number, y: number, w: number, tone = 0): Piece => ({ x: p[0] + ux * t, y: base + y, z: p[1] + uz * t, yaw, w, tone })
    out.ledge.push(at(long / 2, l.tall - 0.3, long))
    if (l.ground) out.ledge.push(at(long / 2, l.ground - 0.1, long))
    // Windows start half a cell from the left end, as in the drawing of the wall.
    const first = (l.cell - (long % l.cell)) / 2, count = Math.floor((first + long) / l.cell + 1e-6)
    for (let c = 0; c <= count; c++) {
      const t = (c + 0.5) * l.cell - first, half = (0.5 - l.narrow) * l.cell
      if (t - half < 0.25 || t + half > long - 0.25) continue
      for (let f = 0; f < l.floors; f++) {
        const y = l.ground + f * l.level, id = noise(b.seed * 3.1 + i * 17 + c * 5.3 + f * 2.7)
        // The shader puts the head of the opening at 76% or 84% of each storey.
        // Leave room under the rooftop cornice, including on split-level blocks.
        const head = y + (l.modern ? 0.84 : 0.76) * l.level
        if (head < l.tall - 0.58 && t - half >= 0.3 && t + half <= long - 0.3) {
          if (l.modern) out.brise.push(at(t, head + 0.04, half * 2 + 0.24))
          else if (l.tall > 7 && (f === 0 || l.own < 0.46)) out.lintel.push(at(t, head, half * 2 + 0.36))
        }
        if (l.balcony) { const p = at(t, y + 0.02 * l.level, (half + 0.1 * l.cell) * 2); out.balcony.push(p); out.slab.push(p) }
        else if (!l.modern && id > 0.72) out.blind.push(at(t, y + 0.45 * l.level, half * 2, id * 97))
        if (!l.modern && id < 0.055) out.cooler.push(at(t + half + 0.32, y + 0.2 * l.level, 1))
      }
    }
    if (l.shops) for (let c = 0; c < Math.floor((first + long) / 4.6); c++) {
      const t = (c + 0.5) * 4.6 - first, id = noise(b.seed * 1.7 + i * 11 + c * 3.9)
      if (t <= 2 || t >= long - 2) continue
      if (id > 0.62) out.awning.push(at(t, 3.1, 3.7, id * 53))
      if (id > 0.48) out.sign.push(at(t, 3.36, 3.92, id * 127))
    }
  }
  return out
}
