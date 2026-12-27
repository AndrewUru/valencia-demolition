import { GAME as g, type Point } from '../config.ts'
import { materials, type Substance } from './materials.ts'

/** Mesh relative to the part centre. The renderer draws it and Rapier uses its hull. */
export type Solid = { vertices: number[]; indices: number[] }
type V3 = [number, number, number]
/** Cable drawn while both ends are attached. It has no collider. */
export type Tie = { a: number; b: number; from: V3; to: V3; r: number; socket: boolean }
export type Part = {
  id: number
  kind: 'floor' | 'column' | 'sill' | 'pier' | 'window' | 'balcony' | 'parapet' | 'roof'
  material: Substance
  pos: Point
  size: Point
  face: number
  level: number
  supports: number[]
  needed: number
  hp: number
  state: 'intact' | 'cracked' | 'loose' | 'falling' | 'rubble'
  delay: number
  solid?: Solid
  look?: {
    color: number
    glass?: boolean
    lines?: { a: V3; b: V3; r: number }[]
    lineColor?: number
    /** Thin decorative surfaces, such as paving. They do not collide. */
    skins?: { color: number; solid: Solid }[]
    road?: { x0: number; x1: number; y: number; z0: number; z1: number }
  }
}
export function generateBuilding() {
  const parts: Part[] = []
  const p = g.pitch,
    h = g.level,
    n = g.bays,
    m = g.depth
  let below: number[][] = []
  for (let l = 0; l < g.floors; l++) {
    function put(
      kind: Part['kind'],
      material: Substance,
      x: number,
      y: number,
      z: number,
      w: number,
      height: number,
      d: number,
      supports: number[],
      needed = 1,
      face = 0,
    ) {
      const id = parts.length
      parts.push({
        id,
        kind,
        material,
        pos: { x, y, z },
        size: { x: w, y: height, z: d },
        face,
        level: l,
        supports,
        needed,
        hp: materials[material].life,
        state: 'intact',
        delay: 0,
      })
      return id
    }
    const base = l * h
    const columns = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: m + 1 }, (_, j) => {
        const feet = [below[i]?.[j], below[i - 1]?.[j], below[i]?.[j - 1], below[i - 1]?.[j - 1]].filter(
          (id): id is number => id !== undefined,
        )
        return put(
          'column',
          'concrete',
          (i - n) * p,
          base + (h - 0.24) / 2,
          (j - m / 2) * p,
          0.32,
          h - 0.25,
          0.32,
          feet,
          l === 0 ? 0 : Math.ceil(feet.length * 0.6),
        )
      }),
    )
    below = Array.from({ length: n }, (_, i) =>
      Array.from({ length: m }, (_, j) => {
        const x = (i - n + 0.5) * p,
          z = (j - m / 2 + 0.5) * p
        const legs = [columns[i][j], columns[i + 1][j], columns[i][j + 1], columns[i + 1][j + 1]]
        const slab = put('floor', 'concrete', x, base + h - 0.12, z, p - 0.016, 0.232, p - 0.016, legs, 2)
        function facade(face: number, index: number) {
          const side = Math.abs(face) === 2,
            sign = Math.sign(face)
          function wall(
            kind: Part['kind'],
            mat: Substance,
            offset: number,
            y: number,
            out: number,
            w: number,
            ht: number,
            d: number,
          ) {
            return put(
              kind,
              mat,
              x + (side ? sign * (p / 2 + out) : offset),
              base + y,
              z + (side ? offset : sign * (p / 2 + out)),
              side ? d : w,
              ht,
              side ? w : d,
              [slab],
              1,
              face,
            )
          }
          const balcony = !side && l > 0 && (index === 0 || index === 2)
          const blank = side && index === 0
          if (blank) wall('pier', 'brick', 0, 1.52, -0.035, p - 0.34, 3.015, 0.24)
          else {
            const foot = balcony ? 0.15 : 1.04
            wall('sill', 'brick', 0, foot / 2, -0.035, p - 0.34, foot - 0.02, 0.24)
            for (const s of [-1, 1])
              wall('pier', 'brick', s * 1.155, (foot + 3.04) / 2, -0.035, 0.54, 3.025 - foot, 0.24)
            wall('pier', 'brick', 0, 2.857, -0.035, 1.76, 0.35, 0.24)
            wall('window', 'glass', 0, (foot + 2.67) / 2, -0.092, 1.755, 2.66 - foot, 0.08)
            if (balcony) wall('balcony', 'steel', 0, 0.085, 0.74, p - 0.23, 0.16, 1.14)
          }
          if (l === g.floors - 1) wall('parapet', 'plaster', 0, h + 0.295, 0, p - 0.02, 0.58, 0.18)
        }
        if (j === m - 1) facade(1, i)
        if (j === 0) facade(-1, i)
        if (i === n - 1) facade(2, j)
        if (i === 0) facade(-2, j)
        if (l === g.floors - 1 && i === 1 && j === 1)
          put('roof', 'plaster', x, base + h + 1.02, z, 2.8, 2, 2.8, [slab])
        return slab
      }),
    )
  }
  return parts
}
export const attached = (p: Part) => p.state === 'intact' || p.state === 'cracked'
export class Structure {
  readonly parts: Part[]
  readonly shock: number
  constructor(parts: Part[] = generateBuilding(), shock: number = g.shock) {
    this.parts = parts
    this.shock = shock
  }
  detached = 0
  get progress() {
    return Math.floor((this.detached * 100) / this.parts.length)
  }

  private loosen(p: Part, delay: number) {
    if (!attached(p)) return
    p.state = 'loose'
    p.delay = delay
  }
  propagate() {
    // All supports have lower IDs, so a single forward pass visits the whole DAG.
    for (const p of this.parts) {
      if (!attached(p) || p.needed === 0) continue
      const stable = p.supports.filter((id) => attached(this.parts[id])).length
      if (stable < p.needed) {
        const dt = Math.max(...p.supports.map((id) => this.parts[id].delay), 0)
        this.loosen(p, dt + 0.065 + (p.id % 5) * 0.016)
      }
    }
  }
  impact(id: number, point: Point, energy: number, shock = this.shock) {
    // Explosions may go off on the ground or on rubble, without a part of their own.
    if (id >= 0 && !attached(this.parts[id])) return
    for (const p of this.parts) {
      if (!attached(p)) continue
      const dx = Math.max(0, Math.abs(p.pos.x - point.x) - p.size.x * 0.5)
      const dy = Math.max(0, Math.abs(p.pos.y - point.y) - p.size.y * 0.5)
      const dz = Math.max(0, Math.abs(p.pos.z - point.z) - p.size.z * 0.5)
      const r = Math.hypot(dx, dy, dz)
      const damage = p.id === id ? energy * 1.8 : energy * Math.max(0, 1 - r / shock) ** 1.35
      if (damage < 0.045) continue
      p.hp -= damage
      if (p.hp <= 0) this.loosen(p, r * 0.05)
      else if (p.hp < materials[p.material].life * 0.8) p.state = 'cracked'
    }
    this.propagate()
  }
  tick(dt: number, release: (p: Part) => void) {
    for (const p of this.parts)
      if (p.state === 'loose' && (p.delay -= dt) <= 0) {
        p.state = 'falling'
        this.detached++
        release(p)
      }
  }
}
