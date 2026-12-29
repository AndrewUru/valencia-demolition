import { type Point } from '../config.ts'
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
  /** Crushed under the load when it gives way. Walls that fit too well would otherwise stay up once loose. */
  crumbles?: boolean
  look?: {
    color: number
    glass?: boolean
    lines?: { a: V3; b: V3; r: number }[]
    lineColor?: number
    /** Thin decorative surfaces, such as paving. They do not collide. */
    skins?: { color: number; solid: Solid; plain?: boolean }[]
    /** Ashlar: joints are drawn on every face except those of plain skins. */
    ashlar?: boolean
    road?: { x0: number; x1: number; y: number; z0: number; z1: number }
  }
}
export const attached = (p: Part) => p.state === 'intact' || p.state === 'cracked'
export class Structure {
  readonly parts: Part[]
  readonly shock: number
  constructor(parts: Part[], shock: number) {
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
