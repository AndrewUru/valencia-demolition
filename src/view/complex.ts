import * as T from 'three'
import type { ComplexMap, ComplexShape } from '../geo/complex.ts'
import type { XY } from '../geo/projection.ts'
import { Batch } from './batch.ts'
import type { GardenMap } from '../geo/garden.ts'
import { gardenGround } from './garden.ts'
import { streets } from './streets.ts'
import { Trees } from './trees.ts'
import { flow, waterSurface } from './water.ts'

const box = ({ ring }: ComplexShape) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

/**
 * Surroundings of the mission in the frame of the complex. Outlines come from
 * OpenStreetMap. The Umbracle is only a volume and cannot be damaged.
 */
export function complexScene(map: ComplexMap, garden: GardenMap, trenches: XY[][] = []) {
  const root = new T.Group()
  const b = new Batch()
  // Joints every ten metres on the main axis give the eye a scale to read.
  for (let x = -100; x <= 100; x += 10) b.box(0xb0ab9c, x, -0.09, 0, 0.12, 0.02, 15)
  // Museu's south terrace, measured on PNOA. Ground decoration, not a target.
  b.box(0xdedbcf, 212, -0.04, 4, 214, 0.04, 8)

  for (const s of map.shapes) {
    const { x0, x1, z0, z1 } = box(s)
    if (s.kind === 'umbracle') {
      const steps = 8, mid = (z0 + z1) / 2, r = (z1 - z0) / 2
      for (let x = x0 + 14; x <= x1 - 14; x += 6)
        for (let k = 0; k < steps; k++) {
          const p = (t: number): [number, number, number] => [x, 1 + 17 * Math.sin(t * Math.PI), mid - r * Math.cos(t * Math.PI)]
          b.beam(0xeeede6, p(k / steps), p((k + 1) / steps), 0.55)
        }
    }
  }
  const trees = new Trees(garden.trees)
  const ground = gardenGround(garden, trenches), floor = ground.getObjectByName('floor')!
  ground.remove(floor)
  root.add(ground, b.build(), streets(map), waterSurface(garden.water), trees.group)
  return { root, floor, trees, flow }
}
