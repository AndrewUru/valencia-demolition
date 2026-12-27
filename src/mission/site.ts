import { DIGGER, GAME as g } from '../config.ts'
import type { Part } from '../physics/structure.ts'
import { generateBuilding } from '../physics/structure.ts'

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
  /** Working lanes for assisted aiming. Manual travel uses the site's craneArea. */
  travel: number
  /** Scale of the visible chassis and its colliders. The boom matches reach and top. */
  chassis: number
}
export type Site = {
  rig: Rig
  shock: number
  /** Ground half-extent of the collider. */
  ground: number
  area: { xMin: number; xMax: number; zMin: number; zMax: number }
  /** Where the excavator starts, if not beside the origin. */
  digger?: { x: number; z: number }
  /** Driving enclosure for the larger crane chassis, including manoeuvring room. */
  craneArea?: Site['area']
  /** Original building: guidance and advance follow its floor slabs. */
  slabs: boolean
  /** Undefined keeps the original camera preset; both presets follow the crane. */
  view?: { distance: number; height: number; ahead: number; roof?: number; under?: number; halfWidth: number; azimuth?: number }
  generate: () => Part[]
}

export const VARA: Site = {
  rig: {
    machineX: g.machineX, reach: g.reach, top: g.top, radius: g.radius,
    minCable: g.minCable, maxCable: g.maxCable, startCable: g.startCable,
    back: 2.45, windup: g.windup, cooldown: g.cooldown, launchSpeed: g.launchSpeed,
    hoistSpeed: g.hoistSpeed, crawlSpeed: 3.1, travel: 0, chassis: 1,
  },
  shock: g.shock,
  ground: 200,
  area: { xMin: DIGGER.xMin, xMax: DIGGER.xMax, zMin: DIGGER.zMin, zMax: DIGGER.zMax },
  craneArea: { xMin: -21, xMax: 28, zMin: -13, zMax: 13 },
  slabs: true,
  generate: generateBuilding,
}

/** Fictional heavy crawler crane, proportioned for structures up to about 30 m. */
export const HEAVY: Rig = {
  machineX: 34, reach: 26, top: 46, radius: 2,
  minCable: 16, maxCable: 43.5, startCable: 34,
  back: 5, windup: 0.75, cooldown: 3.1, launchSpeed: 25,
  hoistSpeed: 9, crawlSpeed: 9, travel: 26, chassis: 1.7,
}
