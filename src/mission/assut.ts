import type { Part } from '../physics/structure.ts'
import { materials } from '../physics/materials.ts'

/** Small arcade prototype, inspired by the cable-stayed bridge rather than a surveyed model. */
export function generateAssut(): Part[] {
  const parts: Part[] = []
  const put = (kind: Part['kind'], x: number, y: number, z: number, w: number, h: number, d: number, supports: number[], needed: number) => {
    const id = parts.length
    const material = kind === 'roof' ? 'steel' : 'concrete'
    parts.push({ id, kind, material, pos: { x, y, z }, size: { x: w, y: h, z: d },
      face: 0, level: 0, supports, needed, hp: materials[material].life, state: 'intact', delay: 0 })
    return id
  }
  for (let i = 0; i < 4; i++) {
    const x = -11.2 + i * 3.2
    const columns = [-1, 1].map((side) => put('column', x, 1.15, side * 2.2, 0.65, 2.3, 0.65, [], 0))
    const deck = put('floor', x, 2.45, 0, 3.17, 0.3, 5.2, columns, 1)
    if (i === 1) put('roof', x, 7.65, 0, 0.8, 10.1, 0.8, [deck], 1)
  }
  return parts
}
