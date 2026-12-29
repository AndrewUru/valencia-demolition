import type { XY } from '../geo/projection.ts'
import type { Tie } from '../physics/structure.ts'
import { agoraFrame, agoraSite } from './agora.ts'
import { assutModel, assutSite } from './assut.ts'
import { ajuntamentFrame, ajuntamentSite } from './ajuntament.ts'
import { bousFrame, bousSite } from './bous.ts'
import { nordFrame, nordSite } from './nord.ts'
import { mestallaFrame, mestallaSite } from './mestalla.ts'
import { nouFrame, nouSite } from './nou-mestalla.ts'
import { serransFrame, serransSite } from './serrans.ts'
import { facing, toComplex, type Frame } from './frame.ts'
import { hemisfericSite } from './hemisferic.ts'
import { montolivetFrame, montolivetSite } from './montolivet.ts'
import { museuFrame, museuSite } from './museu.ts'
import { palauFrame, palauSite } from './palau.ts'
import type { Site } from './site.ts'

/**
 * Frame of the complex: metres, origin at the centre of the Hemisfèric, X along
 * the main axis to the south-east and Z to the south-west. Each objective keeps
 * its own working frame, in which the crane always advances towards -x.
 */
export type Placement = Frame & {
  id: string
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
  { id: 'ajuntament', name: 'Ajuntament de València', short: 'AJUNTAMENT', site: ajuntamentSite, ties: [], ...ajuntamentFrame },
  { id: 'nord', name: 'Estació del Nord', short: 'ESTACIÓ DEL NORD', site: nordSite, ties: [], ...nordFrame },
  { id: 'bous', name: 'Plaça de Bous', short: 'PLAÇA DE BOUS', site: bousSite, ties: [], ...bousFrame },
  { id: 'serrans', name: 'Torres de Serrans', short: 'TORRES DE SERRANS', site: serransSite, ties: [], ...serransFrame },
  { id: 'mestalla', name: 'Mestalla', short: 'MESTALLA', site: mestallaSite, ties: [], ...mestallaFrame },
  { id: 'nou-mestalla', name: 'Nou Mestalla', short: 'NOU MESTALLA', site: nouSite, ties: [], ...nouFrame },
]
/** Moats on the map: holes in the ground that no machine can enter. */
export const PITS = PLACEMENTS.flatMap((p) => (p.site.pit?.rings ?? []).map((r) => {
  const ring = r.map(([x, z]) => toComplex(p, x, z))
  return { ring, closed: [...ring, ring[0]] }
}))
/** The low walls around the moats, which stop machines and cars. */
export const MOATS = PITS.map(({ ring }) => ({ seed: 0, height: 0.9, ring }))
