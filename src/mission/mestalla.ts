import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bowl, mix, Model, pitch, plate, regular, extrude, type P3, type Part } from './stadium.ts'

/**
 * Mestalla. Plan and corner ramps follow OpenStreetMap, the pitch measures the
 * official 105 x 68 m. Heights are estimated from photographs: none are published.
 */
export const MESTALLA = { depth: 170, length: 188, height: 37, ramps: 30 } as const
/** Local -x enters through the long side; the pitch runs along z. */
export const mestallaFrame: Frame = facing([-1495, -1292], [-1577.1, -1260.8])
const middle: [number, number] = [-88, 0]
const orange = 0xe2792c, white = 0xeeebe2, dark = 0x2c2e31, grey = 0xb9b6ac

export function generateMestalla(): Part[] {
  const m = new Model()
  const N = 32
  const { at, sector, upper } = bowl(m, {
    at: middle, sectors: N,
    inner: { depth: 39, length: 57, power: 9 }, outer: { depth: MESTALLA.depth / 2 - 1, length: MESTALLA.length / 2 - 1, power: 5 },
    tiers: [
      { from: [0.02, 1.1], to: [0.42, 8.6], rows: 9, seats: () => orange, line: 0xf0a15e },
      { from: [0.3, 11.5], to: [0.62, 19.5], rows: 7, seats: (k) => (k % 8 < 4 ? white : 0xded9cc), line: 0xc4beb0 },
      // The top tier is famously steep.
      { from: [0.5, 21], to: [0.98, MESTALLA.height - 1.5], rows: 11, seats: (k) => (k % 4 === 1 ? orange : dark), line: 0x5a5d60 },
    ],
    frame: { color: grey, top: MESTALLA.height - 4, r: [1.7, 1.2] },
    facade: [
      { y0: 0.02, y1: 7.5, color: (k) => (k % 4 === 2 ? 0x5b6468 : 0xd6d1c4), line: dark, bars: 3 },
      { y0: 12, y1: 20, color: () => dark, line: 0x6c6f70, bars: 4 },
      { y0: 23, y1: MESTALLA.height, color: (k) => (k % 8 === 0 ? orange : white), line: 0xc9c5b9, bars: 5 },
    ],
  })
  // Only the main stand has a roof: a slab that cantilevers towards the pitch.
  for (let k = 0; k < N; k++) {
    const [a0, a1] = sector(k)
    if (at((a0 + a1) / 2, 1, 0)[0] > middle[0] - 70 || Math.abs(at((a0 + a1) / 2, 1, 0)[2]) > 62) continue
    const roof = (u: number, v: number): P3 => at(mix(a1, a0, u), mix(0.46, 1, v), mix(MESTALLA.height + 7, MESTALLA.height + 3, v))
    m.add('roof', 'steel', plate(roof, 0.7, 2, 1), [upper[k]], 1, {
      color: 0xdedcd3, lineColor: 0x8d9192,
      lines: [0.1, 0.5, 0.9].flatMap((u) => [{ a: roof(u, 0.95), b: at(mix(a1, a0, u), 0.94, MESTALLA.height - 2), r: 0.6 },
        { a: roof(u, 0.03), b: roof(u, 0.97), r: 0.45 }]),
    })
  }
  // Spiral ramps at the corners.
  for (const [x, z] of [[-10, -70], [-13, 78], [-163, 72], [-164, -66]]) {
    let below: number[] = []
    for (let i = 0; i < 4; i++) {
      const y = i * (MESTALLA.ramps / 4) + 0.02, h = MESTALLA.ramps / 4 - 0.04
      const ring = (t: number): P3 => [x + 11.3 * Math.cos(t * 2 * Math.PI), y + h * 0.5 + t * h * 0.4, z + 11.3 * Math.sin(t * 2 * Math.PI)]
      below = [m.add('pier', 'concrete', extrude(regular(x, z, 11, 16), y, y + h), below, below.length ? 1 : 0, {
        color: i % 2 ? 0xd9d5c9 : 0xcdc8ba, lineColor: dark,
        lines: Array.from({ length: 16 }, (_, j) => ({ a: ring(j / 16), b: ring((j + 1) / 16), r: 1.3 })),
      })]
    }
  }
  return m.parts
}
export const mestallaSite: Site = {
  rig: { ...HEAVY, travel: 88, startCable: 38 },
  shock: 15,
  view: { distance: 175, height: 22, ahead: 74, roof: 46, halfWidth: 95, azimuth: 0.6 },
  generate: generateMestalla,
  ground: () => pitch(middle),
}
