import type { Block, City } from '../geo/city.ts'
import type { Tree } from '../geo/garden.ts'
import { contains, type XY } from '../geo/projection.ts'
import { ajuntamentFrame } from './ajuntament.ts'
import { toComplex, toLocal } from './frame.ts'

/**
 * Plaça de l'Ajuntament, in the frame of the town hall: +x towards the Correos
 * building, +z towards the station. Kiosks, lawns and outlines of buildings come
 * from OpenStreetMap; paving, trees and the rings of the fountain were read off
 * the PNOA orthophoto. The basin measures the published 20 m across.
 */
export const FOUNTAIN = { x: 41, z: -81, radius: 10 } as const
export const VINATEA = { x: 32.5, z: -119.5, half: 1.5 } as const
/** Centre and turn of each flower stall, and whether it is the larger tourist office or bookshop. */
export const KIOSKS: [number, number, number][] = [
  [59.8, 40.1, 1.62], [67.2, 39.8, 1.62], [74.4, 39.5, 1.62], [35.3, 27.3, 0.04], [86.3, 14.7, 0.35], [83.9, 7.3, 0.35], [81.4, -0.2, 0.35],
  [76.2, -16.6, 0.35], [73.9, -23.9, 0.35], [71.5, -31.4, 0.35], [33.9, -34, 0.04], [69, -38.8, 0.35], [88.8, 22.3, 0.35],
]
export const LAMPS: XY[] = [
  ...[-41, -28, -15, 15, 28, 41].map((z): XY => [9.4, z]), ...[-46, -30, -14, 2, 18, 34, 47].map((z): XY => [28.6, z]),
  [44, -51], [58, -50], [62, -44], [80, -10], [89, 10], [95, 30], [88, 48], [70, 55], [50, 55], [25, -60], [25, -84], [25, -106], [58, -66], [47, -101], [38, -114], [9.4, -70], [9.4, -100], [9.4, -130],
]
export const BENCHES: [number, number, number][] = [
  ...[-26, -10, 8, 24].map((z): [number, number, number] => [41.2, z, 0]), ...[46, 56, 66].map((x): [number, number, number] => [x, 35.4, Math.PI / 2]),
  [27.6, -76, 0], [27.6, -90, 0], [61.6, -72, 0.2],
]
/** Planes and pines, palms and the clipped orange trees along the façade. */
export const TREES: Tree[] = [
  ...([[64, -45, 4.6], [70, -44, 4], [79, -28, 3.6], [82, -21, 3.8], [85, -9, 4.4], [88, -3, 4.2], [89, 3.5, 3.6], [94, 17, 4.6], [96, 24, 4.8], [95.5, 31, 4.6], [84, 46, 4.8], [77, 50, 4.2], [69, 49.5, 4.4], [61, 48.5, 4.4], [53, 50, 4], [46, 49, 4.6], [35.5, -29, 3.8], [34.5, -22, 4.4], [34, -9, 4], [34, 6.5, 3.8], [34.5, 19, 3.8], [57, -72, 2.6], [56, -91, 2]] as XY3[]).map(([x, z, r]): Tree => [x, z, r, 0]),
  [42.5, 38, 3.6, 2],
  ...([[60, -43.5, 2.7], [55.5, -42.6, 2.6], [51.5, -43.4, 2.8], [47.5, -42, 2.6], [43.5, -42.8, 2.6], [30, 31, 2.3], [31, -70, 2], [49, -69.5, 1.7], [30, -97, 1.9], [38, -108, 2]] as XY3[]).map(([x, z, r]): Tree => [x, z, r, 1]),
  ...([[5, -33, 1.7], [5.2, -21.5, 1.8], [5.4, 19.5, 1.8], [5.4, 26.5, 1.5], [5.4, 33.5, 1.6], [5, -69, 1.7], [5, -76, 1.8], [5, -84, 1.6]] as XY3[]).map(([x, z, r]): Tree => [x, z, r, 0]),
]
type XY3 = [number, number, number]
/** Everything planted on the square itself is listed above; the rest of the mapped trees stay. */
export const planted = (p: XY) => { const [x, z] = toLocal(ajuntamentFrame, ...p); return x > -2 && x < 99 && z > -112 && z < 56 && !(x > 62 && z < -49) }
const place = (x: number, z: number) => toComplex(ajuntamentFrame, x, z)
const round = (x: number, z: number, r: number, n: number) => Array.from({ length: n }, (_, i) => place(x + r * Math.cos((i * 2 * Math.PI) / n), z + r * Math.sin((i * 2 * Math.PI) / n)))

/** Only the buildings with a mapped or published name carry it; the others are described by where they stand. */
export type Style = {
  name: string; at: XY; height: number; floors: number; wall: number; trim: number; roof?: number; ground?: 'arches' | 'shops'; spacing?: number
  balcony?: 'each' | 'long' | 'none'; top?: 'balustrade' | 'merlons' | 'plain'; glazed?: boolean; colonnade?: boolean; crown?: Crown[]
}
/** Turrets and domes: centre, radius, height of the drum and of what stands on it. */
export type Crown = { x: number; z: number; r: number; drum: number; dome?: number; color?: number; kind?: 'dome' | 'lantern' | 'drum' | 'pinnacles' | 'lattice' | 'slab' }

/** Buildings around the square. Heights without a published figure were estimated from photographs level with the roofs. */
export const FRONTS: Style[] = [
  { name: 'Edifici de Correus i Telègrafs', at: [140, 30], height: 21, floors: 2, wall: 0xe0cc9f, trim: 0xefe1bd, ground: 'arches', spacing: 5.4, balcony: 'none', top: 'balustrade', roof: 0xb9a98a, crown: [
    { x: 125, z: 5.6, r: 4.6, drum: 5, dome: 4.6, color: 0xd6c498 }, { x: 139, z: 56, r: 4.6, drum: 5, dome: 4.6, color: 0xd6c498 }, { x: 138, z: 30, r: 3.1, drum: 6, dome: 21, kind: 'lattice', color: 0x6d6250 }] },
  { name: 'cantonada de Correus, blanca', at: [120, -18], height: 27, floors: 5, wall: 0xf0ece2, trim: 0xfbf8f0, spacing: 3, balcony: 'each', top: 'merlons', crown: [{ x: 116.5, z: -17.6, r: 3.2, drum: 1.5, kind: 'pinnacles', dome: 6, color: 0xf6f2e8 }] },
  { name: 'carrer de Correus, groga', at: [118, -35], height: 26.5, floors: 5, wall: 0xdba860, trim: 0xeccf98, spacing: 2.8, balcony: 'long', top: 'merlons' },
  { name: 'nord de Correus, cúpula', at: [125, -50], height: 24.5, floors: 5, wall: 0xc8a37c, trim: 0xe2cba9, spacing: 3, balcony: 'each', top: 'balustrade', crown: [{ x: 108, z: -52, r: 3.3, drum: 3.2, dome: 3.4, color: 0xc9c6bd }] },
  { name: 'sud 1, llanterna', at: [36, 90], height: 35, floors: 8, wall: 0xded0bd, trim: 0xf0e7d8, ground: 'arches', spacing: 3.1, balcony: 'long', crown: [{ x: 33.8, z: 84.2, r: 2, drum: 4.4, dome: 3, color: 0x7d6a4c, kind: 'lantern' }] },
  { name: 'sud 2', at: [56, 90], height: 35.5, floors: 8, wall: 0xe8e0d0, trim: 0xf7f1e4, ground: 'arches', spacing: 3.2, balcony: 'each' },
  { name: 'sud 3', at: [77, 85], height: 34.5, floors: 8, wall: 0xe6ddca, trim: 0xf4ecdc, ground: 'arches', spacing: 3.3, balcony: 'long' },
  { name: 'Edifici Telefónica', at: [95, 85], height: 34, floors: 7, wall: 0xdcc79c, trim: 0xeddfbd, ground: 'arches', spacing: 3.6, balcony: 'none', roof: 0xa8765a, crown: [{ x: 98.6, z: 81.5, r: 2.4, drum: 4.4, dome: 3.4, color: 0x4f7f6c }] },
  { name: 'sud-est, cantonada', at: [121, 92], height: 34, floors: 8, wall: 0xe7ddc9, trim: 0xf5eddd, ground: 'arches', spacing: 3, balcony: 'long', crown: [{ x: 122, z: 89, r: 4.2, drum: 5.5, dome: 3.6, color: 0xd9cdb6 }] },
  { name: 'Edifici Generali', at: [-12, 70], height: 33.5, floors: 7, wall: 0xece6d8, trim: 0xfaf5ea, ground: 'arches', spacing: 3.2, balcony: 'long', crown: [{ x: -14.5, z: 72, r: 4, drum: 7.5, dome: 5.4, color: 0x24407f }, { x: -5.5, z: 62.5, r: 1.1, drum: 2.6, kind: 'drum', color: 0x2a2a2c }] },
  { name: 'oest 1, torrassa', at: [-6, -76], height: 34, floors: 8, wall: 0xf1ece0, trim: 0xfdf9f0, ground: 'shops', spacing: 3, balcony: 'each', crown: [{ x: -6.4, z: -67, r: 3.7, drum: 9, dome: 3.4, color: 0xf1ece0, kind: 'lantern' }] },
  { name: 'oest 2, tambor', at: [-10, -118], height: 33, floors: 8, wall: 0xf0ebe0, trim: 0xfcf8ef, ground: 'shops', spacing: 2.9, balcony: 'each', crown: [{ x: -5.8, z: -113, r: 4.8, drum: 5, kind: 'drum', color: 0xf0ebe0 }] },
  { name: 'oest 3, tambor', at: [-18, -138], height: 34, floors: 9, wall: 0xe5dbc2, trim: 0xf5eddb, ground: 'shops', spacing: 3, balcony: 'each', crown: [{ x: -4.6, z: -135.6, r: 3.6, drum: 5, kind: 'drum', color: 0xe5dbc2 }] },
  { name: 'Ateneu Mercantil', at: [80, -120], height: 33, floors: 7, wall: 0xe4dccb, trim: 0xf3ecdd, ground: 'shops', spacing: 3.7, balcony: 'none', colonnade: true, top: 'merlons' },
  { name: 'est 1, vidre', at: [90, -100], height: 31, floors: 9, wall: 0x7d8488, trim: 0xb9bdbd, ground: 'shops', spacing: 2.4, balcony: 'none', glazed: true, top: 'plain' },
  { name: 'est 2', at: [100, -82], height: 29, floors: 7, wall: 0xd9d2c4, trim: 0xe9e4d8, ground: 'shops', spacing: 3, balcony: 'long' },
  { name: 'Edifici Rialto', at: [65, -145], height: 33, floors: 7, wall: 0xe0d4b4, trim: 0xf0e6cb, ground: 'shops', spacing: 3.6, balcony: 'none', top: 'plain', crown: [{ x: 60.2, z: -131.5, r: 1.7, drum: 6, kind: 'slab', color: 0xd19c3d }] },
  { name: 'nord del Rialto', at: [56, -147], height: 31, floors: 8, wall: 0xe6dfce, trim: 0xf5efe0, ground: 'shops', spacing: 3, balcony: 'long' },
]
export type Front = { style: Style; block: Block }
/** Give the mapped blocks around the square their own height; the city view leaves them out. */
export function fronts(city: City, list = FRONTS): Front[] {
  return list.flatMap((style) => {
    const p = place(...style.at), block = city.blocks.find((b) => contains([...b.ring, b.ring[0]], p))
    if (!block || block.dressed) return []
    block.height = style.height
    block.dressed = true
    return [{ style, block }]
  })
}
/** The basin and the monument stop machines. Stalls and lamps do not. */
export const OBSTACLES: Block[] = [
  { seed: 0, height: 1.1, ring: round(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.radius, 20) },
  { seed: 0, height: 7.6, ring: round(VINATEA.x, VINATEA.z, VINATEA.half * 1.5, 8) },
]
