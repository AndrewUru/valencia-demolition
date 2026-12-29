import type { Block, City } from '../geo/city.ts'
import type { XY } from '../geo/projection.ts'
import { BOUS, bousFrame } from './bous.ts'
import { toComplex, toLocal } from './frame.ts'
import { nordFrame } from './nord.ts'
import type { Style } from './plaza.ts'

/**
 * Surroundings of the station and the bullring, in the frame of the station: +x over
 * the carrer de Xàtiva, -x along the tracks and +z towards the bullring.
 */
const nord = (x: number, z: number) => toComplex(nordFrame, x, z)
/** Middle of the bullring in the same frame. */
export const RING = toLocal(nordFrame, ...toComplex(bousFrame, -BOUS.radius, 0))
/** Two monumental lamps before the entrance and smaller ones around the square: position and turn. */
export const TALL: XY[] = [[25, -15], [25, 15]]
export const LOW: XY[] = [[13, -32], [13, 32], [38, -30], [38, -10], [38, 10], [38, 30], ...[-60, -35, -10, 15, 40, 65].map((a): XY => { const q = (a * Math.PI) / 180; return [RING[0] + 54 * Math.cos(q), RING[1] + 54 * Math.sin(q)] })]
export const SEATS: [number, number, number][] = [[18, -26, 0], [18, -20, 0], [18, 20, 0], [18, 26, 0], [33, -22, 0], [33, 22, 0]]
/** Bullfighter in bronze, beside the ring. Its exact place was estimated from photographs. */
export const TORERO = { x: 17, z: 47 } as const

export const within = (p: XY) => {
  const [x, z] = toLocal(nordFrame, ...p)
  return (x > -212 && x < 9.5 && Math.abs(z) < 37) || Math.hypot(x - RING[0], z - RING[1]) < BOUS.radius + 1
}
/** Both landmarks replace the plain blocks of the map. Call it once, before anything reads the city. */
export function vacate(city: City) {
  // Neighbours that only touch the outline stay.
  city.blocks = city.blocks.filter((b) => b.ring.filter(within).length < b.ring.length * 0.5)
  city.trees = city.trees.filter((p) => { const [x, z] = toLocal(nordFrame, ...p); return !within(p) && !(x > 0 && x < 52 && Math.abs(z) < 37) })
  return city
}
/** Heights without a published figure come from the floors counted in photographs. Positions use the frame of the town hall, as in the square. */
export const QUARTER: Style[] = [
  { name: 'Edifici La Unió i el Fènix', at: [32, 225.6], height: 31, floors: 7, wall: 0xe9e1cf, trim: 0xf8f2e4, ground: 'shops', spacing: 3, balcony: 'long', top: 'balustrade', roof: 0x6b6f73, crown: [{ x: 32, z: 236, r: 4.4, drum: 5, dome: 5, color: 0x4f565c }] },
  { name: 'Antic Cine Capitol', at: [79.4, 224.2], height: 27, floors: 7, wall: 0xb9674a, trim: 0xe9d9bd, ground: 'shops', spacing: 3.4, balcony: 'none', top: 'plain' },
  { name: 'carrer de Xàtiva, oest', at: [35.2, 181.9], height: 30, floors: 8, wall: 0xe4d8c1, trim: 0xf4ecda, ground: 'shops', spacing: 3, balcony: 'each' },
  { name: 'carrer de Xàtiva, est', at: [145.6, 258.6], height: 31, floors: 8, wall: 0xdccbab, trim: 0xf0e5cd, ground: 'shops', spacing: 3.1, balcony: 'long', top: 'merlons' },
  { name: 'davant de la plaça de bous', at: [147.7, 238.5], height: 20, floors: 5, wall: 0xd9b98f, trim: 0xefdcbd, ground: 'shops', spacing: 2.9, balcony: 'each' },
  { name: 'cantonada del carrer de Russafa', at: [175.3, 333], height: 24, floors: 6, wall: 0xeae2d3, trim: 0xf8f3e8, ground: 'shops', spacing: 3, balcony: 'each', top: 'balustrade' },
  { name: 'Casa Judía', at: [116, 555.3], height: 27, floors: 7, wall: 0xe08a63, trim: 0x5fa39a, ground: 'shops', spacing: 2.9, balcony: 'long', top: 'plain' },
]
/** The statue stops machines; lamps and benches give way. */
export const QUARTER_OBSTACLES: Block[] = [{ seed: 0, height: 3.4, ring: ([[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]] as XY[]).map(([a, b]) => nord(TORERO.x + a, TORERO.z + b)) }]
