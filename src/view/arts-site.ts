import * as T from 'three'
import { Batch } from './batch.ts'

/** Playable work platform with ornamental pools. Its layout is illustrative, not surveyed. */
export function artsSite(scene: T.Scene, bridge = false) {
  const b = new Batch()
  const pave = 0xc8c3b4, rim = 0xf4f3e8, water = 0x5fb6c6
  b.box(pave, 0, -0.35, 0, 1400, 0.6, 1400)
  if (bridge) {
    // The deck crosses the old river bed, east of the museum. Pools lie on both sides.
    for (const s of [-1, 1]) {
      b.box(water, -78, -0.02, s * 58, 130, 0.06, 56)
      for (const dz of [-28, 28]) b.box(rim, -78, 0.12, s * 58 + dz, 131, 0.35, 0.8)
      for (const x of [-143, -13]) b.box(rim, x, 0.12, s * 58, 0.8, 0.35, 56)
    }
    b.box(0x8fa777, -190, -0.03, 0, 46, 0.06, 190)
  } else {
    // Pools north and south; the strip between them is kept dry for the machinery.
    for (const s of [-1, 1]) {
      b.box(water, -50, -0.02, s * 62, 190, 0.06, 48)
      for (const dz of [-24, 24]) b.box(rim, -50, 0.12, s * 62 + dz, 191, 0.35, 0.8)
      for (const x of [-145, 45]) b.box(rim, x, 0.12, s * 62, 0.8, 0.35, 48)
    }
  }
  // Paving joints every ten metres give the eye a real scale to read.
  for (let x = -230; x <= 60; x += 10) b.box(0xb0ab9c, x, -0.045, 0, 0.12, 0.02, bridge ? 60 : 76)
  for (let z = -30; z <= 30; z += 10) b.box(0xb0ab9c, -85, -0.045, z, 290, 0.02, 0.12)
  scene.add(b.build(false))
}
