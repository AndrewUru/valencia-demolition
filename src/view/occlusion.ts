import * as T from 'three'
import type { Point } from '../config.ts'

type Ray = (from: Point, dir: Point, max: number) => number | undefined
type Item = { things: T.Object3D[]; points: T.Vector3[]; middle: T.Vector3; blocked: number; far: () => number }
/** Metres within which nothing is ever hidden, and points tried in each look. */
const NEAR = 170, PACE = 6

/**
 * Leaves out what the buildings hide. Each large group is stood for by the
 * corners of its box at its full height, so it errs on the side of drawing. It
 * takes two looks in a row to hide something and a single one to show it.
 */
export class Occlusion {
  private items: Item[] = []
  private turn = 0
  private ray: Ray
  constructor(ray: Ray) { this.ray = ray }
  add(things: T.Object3D[], box: T.Box3, far: () => number) {
    const { min, max } = box, xs = [min.x, (min.x + max.x) / 2, max.x], zs = [min.z, (min.z + max.z) / 2, max.z]
    this.items.push({ things, far, blocked: 0, middle: box.getCenter(new T.Vector3()), points: xs.flatMap((x) => zs.map((z) => new T.Vector3(x, max.y, z))) })
  }
  /** Whether a straight line from the eye reaches a point. */
  sees(eye: T.Vector3, p: Point) {
    const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, l = Math.hypot(x, y, z)
    return l < 1 || this.ray(eye, { x: x / l, y: y / l, z: z / l }, l) === undefined
  }
  private look(item: Item, eye: T.Vector3) {
    const d = Math.min(...item.points.map((p) => Math.hypot(p.x - eye.x, p.z - eye.z)), Math.hypot(item.middle.x - eye.x, item.middle.z - eye.z))
    if (d > item.far()) item.blocked = 2
    else if (d < NEAR || item.points.some((p) => this.sees(eye, p))) item.blocked = 0
    else item.blocked++
    for (const o of item.things) o.visible = item.blocked < 2
  }
  /** A few at a time, or all of them after a jump. */
  update(eye: T.Vector3, all = false) {
    if (all) for (const i of this.items) { this.look(i, eye); if (i.blocked === 1) this.look(i, eye) }
    else for (let n = 0; n < Math.min(PACE, this.items.length) / 3; n++) this.look(this.items[this.turn++ % this.items.length], eye)
  }
}
