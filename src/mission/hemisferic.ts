import type { Part } from '../physics/structure.ts'
import { materials } from '../physics/materials.ts'

/** Arcade-scale prototype: four independent structural bays, not survey geometry. */
export function generateHemisferic(): Part[] {
  const parts: Part[] = []
  const put = (kind: Part['kind'], x: number, y: number, z: number, w: number, h: number, d: number, supports: number[], needed: number) => {
    const id = parts.length
    const material = kind === 'roof' ? 'plaster' : 'concrete'
    parts.push({ id, kind, material, pos: { x, y, z }, size: { x: w, y: h, z: d },
      face: 0, level: 0, supports, needed, hp: materials[material].life, state: 'intact', delay: 0 })
    return id
  }
  for (let i = 0; i < 4; i++) {
    const x = -11.2 + i * 3.2
    const width = i === 0 || i === 3 ? 5.2 : 7.2
    const supports = [-1, 1].map((s) => put('column', x, 1.1, s * (width / 2 - 0.4), 0.42, 2.2, 0.42, [], 0))
    const slab = put('floor', x, 2.3, 0, 3.17, 0.28, width, supports, 1)
    put('roof', x, 4.25, 0, 3.15, 3.65, width, [slab], 1)
  }
  return parts
}
