import type { Part, Solid } from '../physics/structure.ts'

/** Crane geometry in metres and metres per second. */
export type Rig = {
  machineX: number
  /** Starting position, when parts of the structure lie beyond x = 0. */
  startX?: number
  reach: number
  top: number
  radius: number
  minCable: number
  maxCable: number
  startCable: number
  /** Horizontal pull-back before the ball is released. */
  back: number
  windup: number
  cooldown: number
  launchSpeed: number
  hoistSpeed: number
  crawlSpeed: number
  /** Working lanes for assisted aiming. */
  travel: number
  /** Scale of the visible chassis and its colliders. The boom matches reach and top. */
  chassis: number
}
export type Site = {
  rig: Rig
  shock: number
  /** Where the excavator starts, if not beside the origin. */
  digger?: { x: number; z: number }
  /** Camera preset. It follows the crane. */
  view: { distance: number; height: number; ahead: number; roof?: number; under?: number; halfWidth: number; azimuth?: number }
  generate: () => Part[]
  /**
   * Dry moat around the building. `lids` are the convex pieces of ground at street
   * level, `solids` the sloping masonry inside and `rings` what machines cannot enter.
   */
  pit?: { depth: number; lids: [number, number][][]; solids: Solid[]; rings: [number, number][][] }
  /** Drawn on the ground, but neither solid nor a target. */
  ground?: () => Part[]
}

/** Fictional heavy crawler crane, proportioned for structures up to about 30 m. */
export const HEAVY: Rig = {
  machineX: 34, reach: 26, top: 46, radius: 2,
  minCable: 16, maxCable: 43.5, startCable: 34,
  back: 5, windup: 0.75, cooldown: 3.1, launchSpeed: 25,
  hoistSpeed: 9, crawlSpeed: 9, travel: 26, chassis: 1.7,
}
