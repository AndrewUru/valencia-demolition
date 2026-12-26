import type { XY } from '../geo/projection.ts'
import type { Tie } from '../physics/structure.ts'
import { ArtsMission, type ArtsObjectiveId } from './arts.ts'
import { assutModel, assutSite } from './assut.ts'
import { hemisfericSite } from './hemisferic.ts'
import type { Site } from './site.ts'
import { attached, type Part } from '../physics/structure.ts'

/**
 * Frame of the complex: metres, origin at the centre of the Hemisfèric, X along
 * the main axis to the south-east and Z to the south-west. Each objective keeps
 * its own working frame, in which the crane always advances towards -x.
 */
export type Placement = {
  id: ArtsObjectiveId
  name: string
  short: string
  site: Site
  ties: Tie[]
  origin: XY
  /** Rotation about the vertical axis, in radians. */
  yaw: number
}
/** Joints of the 180 m deck, read off the PNOA orthophoto. */
export const ASSUT_JOINTS: [XY, XY] = [[423.4, -154], [398.6, 24.3]]
const [north, south] = ASSUT_JOINTS

export const PLACEMENTS: Placement[] = [
  { id: 'hemisferic', name: 'Hemisfèric', short: 'HEMISFÈRIC', site: hemisfericSite, ties: [], origin: [50, 0], yaw: 0 },
  {
    id: 'assut', name: "Pont de l'Assut de l'Or", short: "PONT DE L'ASSUT", site: assutSite, ties: assutModel().ties,
    origin: north,
    // Local -x runs from the north joint to the pylon.
    yaw: Math.atan2(south[1] - north[1], north[0] - south[0]),
  },
]
export function toComplex({ origin, yaw }: Pick<Placement, 'origin' | 'yaw'>, x: number, z: number): XY {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [origin[0] + x * c + z * s, origin[1] - x * s + z * c]
}

/** Overall mission state, rebuilt from the parts of every modelled objective. */
export function missionState(parts: readonly (readonly Part[])[]) {
  let offset = 0
  const ids = parts.map((list) => {
    const start = offset
    offset += list.length
    return list.map((p) => start + p.id)
  })
  const mission = new ArtsMission(Object.fromEntries(PLACEMENTS.map((p, i) => [p.id, ids[i]])))
  parts.forEach((list, i) => list.forEach((p) => {
    if (!attached(p) && p.state !== 'loose') mission.detach(ids[i][p.id])
  }))
  const status = PLACEMENTS.map((p) => mission.status(p.id))
  const total = status.reduce((n, s) => n + s.total, 0), done = status.reduce((n, s) => n + s.demolished, 0)
  return { mission, status, percent: Math.floor((done * 100) / total) }
}
