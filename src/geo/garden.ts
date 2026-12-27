import type { XY } from './projection.ts'

/** Ground covers are listed in painting order: later ones lie over earlier ones. */
export const COVERS = ['park', 'garden', 'grass', 'forest', 'sand', 'rock'] as const
export type Cover = (typeof COVERS)[number]
export const TREES = ['round', 'palm', 'pine', 'cypress'] as const
export type Area = { osm: number; kind: Cover; ring: XY[]; holes?: XY[][] }
/** `deep` marks the stream and ponds of the riverbed; the others are shallow architectural pools. */
export type Pool = { osm: number; deep: boolean; ring: XY[]; holes?: XY[][] }
export type Path = { osm: number; kind: 'foot' | 'cycle' | 'bridge'; width: number; line: XY[] }
export type Hedge = { osm: number; height: number; line: XY[] }
/** x, z, crown radius and index in TREES. */
export type Tree = [number, number, number, number]
export type GardenMap = {
  source: string; license: string; crowns: string
  areas: Area[]; water: Pool[]; paths: Path[]; hedges: Hedge[]; trees: Tree[]
}
export const gardenFrom = (source: string): GardenMap => JSON.parse(source)
