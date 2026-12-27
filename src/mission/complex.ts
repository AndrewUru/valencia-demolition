import type { XY } from '../geo/projection.ts'
import type { Tie } from '../physics/structure.ts'
import { ArtsMission, type ArtsObjectiveId } from './arts.ts'
import { agoraFrame, agoraSite } from './agora.ts'
import { assutModel, assutSite } from './assut.ts'
import { facing, type Frame } from './frame.ts'
import { hemisfericSite } from './hemisferic.ts'
import { montolivetFrame, montolivetSite } from './montolivet.ts'
import { museuFrame, museuSite } from './museu.ts'
import { palauFrame, palauSite } from './palau.ts'
import type { Site } from './site.ts'
import { attached, type Part } from '../physics/structure.ts'

/**
 * Frame of the complex: metres, origin at the centre of the Hemisfèric, X along
 * the main axis to the south-east and Z to the south-west. Each objective keeps
 * its own working frame, in which the crane always advances towards -x.
 */
export type Placement = Frame & {
  id: ArtsObjectiveId
  name: string
  short: string
  site: Site
  ties: Tie[]
}
/** Joints of the 180 m deck, read off the PNOA orthophoto. */
export const ASSUT_JOINTS: [XY, XY] = [[423.4, -154], [398.6, 24.3]]
const [north, south] = ASSUT_JOINTS

export const PLACEMENTS: Placement[] = [
  { id: 'hemisferic', name: 'Hemisfèric', short: 'HEMISFÈRIC', site: hemisfericSite, ties: [], origin: [50, 0], yaw: 0 },
  // Local -x runs from the north joint to the pylon.
  { id: 'assut', name: "Pont de l'Assut de l'Or", short: "PONT DE L'ASSUT", site: assutSite, ties: assutModel().ties, ...facing(north, south) },
  { id: 'montolivet', name: 'Pont de Montolivet', short: 'MONTOLIVET', site: montolivetSite, ties: [], ...montolivetFrame },
  { id: 'museu', name: 'Museu de les Ciències', short: 'MUSEU DE LES CIÈNCIES', site: museuSite, ties: [], ...museuFrame },
  { id: 'palau', name: 'Palau de les Arts', short: 'PALAU DE LES ARTS', site: palauSite, ties: [], ...palauFrame },
  { id: 'agora', name: 'Àgora · CaixaForum', short: 'ÀGORA · CAIXAFORUM', site: agoraSite, ties: [], ...agoraFrame },
]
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
