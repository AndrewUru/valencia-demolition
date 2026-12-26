import * as T from 'three'
import { Batch } from './batch.ts'

/** Temporary playable work platform and reflecting pools; dimensions are illustrative. */
export function artsSite(scene: T.Scene, bridge = false) {
  const b = new Batch()
  b.box(0xdcd9cc, 0, -0.12, 0, 180, 0.2, 140)
  if (bridge) {
    // The shallow blue plane is visual only; physics still uses the level work surface.
    b.box(0x71c8d3, -6.4, 0.01, 0, 18, 0.02, 17)
    for (const x of [-15.5, 2.7]) b.box(0xf4f3e8, x, 0.08, 0, 0.25, 0.16, 17)
  }
  for (const z of [-21, 21]) {
    b.box(0xecebe1, -6, 0.015, z, 90, 0.05, 29)
    b.box(0x71c8d3, -6, 0.055, z, 82, 0.035, 23)
    for (const dz of [-11.6, 11.6]) b.box(0xf4f3e8, -6, 0.11, z + dz, 82, 0.18, 0.25)
  }
  for (const z of [-8, 8]) b.box(0xf0f0e9, -6, 0.04, z, 46, 0.08, 1.6)
  scene.add(b.build(false))
}
