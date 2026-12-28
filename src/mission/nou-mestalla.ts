import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { bars, bowl, mix, Model, pitch, plate, sweep, type P3, type Part } from './stadium.ts'

/**
 * Nou Mestalla as designed, still under construction. The oval follows
 * OpenStreetMap; the 50 roof columns of 38 m are published by the club. The
 * remaining heights and the section of the stands are estimates.
 */
export const NOU = { depth: 228, length: 262, columns: 50, column: 38, tiers: 3, eave: 46 } as const
export const nouFrame: Frame = facing([-5243, -260], [-5160.8, -338.7])
const middle: [number, number] = [-114, 0]
const white = 0xf0efe9, orange = 0xe88336, dark = 0x3a4145

export function generateNouMestalla(): Part[] {
  const m = new Model()
  const N = NOU.columns
  const { at, angle, sector, frames } = bowl(m, {
    at: middle, sectors: N,
    inner: { depth: 41, length: 60, power: 5 }, outer: { depth: NOU.depth / 2 - 6, length: NOU.length / 2 - 6, power: 2.15 },
    tiers: [
      { from: [0.02, 1], to: [0.4, 11], rows: 8, seats: () => orange, line: 0xf3a869 },
      { from: [0.4, 14.5], to: [0.6, 21], rows: 5, seats: () => white, line: 0xcfccc2 },
      { from: [0.56, 24.5], to: [0.95, 36.5], rows: 9, seats: (k) => (k % 5 === 2 ? 0x33383b : orange), line: 0xb85f22 },
    ],
    frame: { color: 0xd9d8d2, top: NOU.column, r: [1.5, 1.2] },
    facade: [
      { y0: 0.02, y1: 9, color: () => 0x86a2a8, glass: true, line: white, bars: 3 },
      { y0: 11, y1: 22, color: (k) => (k % 2 ? 0xe9e8e2 : 0xdddcd5), line: 0xc3c2ba, bars: 5 },
    ],
  })
  // Slanting blades that wrap the upper half, compression ring and translucent roof.
  const out = (a: number, t: number, y: number, by: number): P3 => {
    const p = at(a, t, y), l = Math.hypot(p[0] - middle[0], p[2] - middle[1])
    return [p[0] + ((p[0] - middle[0]) / l) * by, y, p[2] + ((p[2] - middle[1]) / l) * by]
  }
  const ring: number[] = []
  for (let k = 0; k < N; k++) {
    const [a0, a1] = sector(k), pair = [frames[k], frames[(k + 1) % N]]
    const blade = (u: number, v: number) => out(mix(a1, a0, u), 1, mix(23, NOU.eave - 1.2, v), 0.5 + 5 * Math.sin(v * 1.9))
    m.add('sill', 'steel', plate(blade, 0.35, 2, 3), pair, 1, {
      color: k % 2 ? 0xf2f1ec : 0xe4e3dd, lineColor: 0xffffff,
      lines: Array.from({ length: 5 }, (_, i) => bars((t) => blade((i + 0.5) / 5, t), 0.4, 3)).flat(),
    })
    ring.push(m.add('roof', 'steel', sweep((t) => out(angle(mix(k + 0.01, k + 0.99, t)), 1, NOU.eave - 0.4, 3), () => [2.6, 2], 2), pair, 1, {
      color: white, lineColor: 0xd5d4cd, lines: bars((t) => at(angle(k), mix(0.965, 1, t), mix(NOU.column - 1, NOU.eave - 1, t)), 0.9, 1),
    }))
  }
  for (let k = 0; k < N; k++) {
    const [a0, a1] = sector(k)
    const roof = (u: number, v: number) => at(mix(a1, a0, u), mix(0.22, 1.01, v), NOU.eave - 5.5 * Math.sin((1 - v) * 1.2))
    m.add('roof', 'glass', plate(roof, 0.4, 2, 3), [ring[k]], 1, {
      color: 0xe8efee, glass: true, lineColor: k % 5 ? white : dark,
      lines: [...bars((t) => roof(0, t), 0.5, 3), ...bars((t) => roof(0.5, t), 0.28, 3), ...bars((t) => roof(t, 0.02), 0.7, 2), ...bars((t) => roof(t, 0.5), 0.25, 2)],
    })
  }
  return m.parts
}
export const nouSite: Site = {
  rig: { ...HEAVY, top: 74, reach: 34, machineX: 42, minCable: 16, maxCable: 71.5, startCable: 52, travel: 118 },
  shock: 18,
  view: { distance: 225, height: 28, ahead: 100, roof: 58, halfWidth: 130, azimuth: 0.6 },
  generate: generateNouMestalla,
  ground: () => pitch(middle),
}
