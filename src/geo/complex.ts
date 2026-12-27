import type { XY } from './projection.ts'

/** Roads keep their centre line in `ring`; roundabouts, their centre, with the radius in `width`. */
export type ComplexShape = { osm: number; kind: string; name?: string; height?: number; base?: number; width?: number; ring: XY[] }
export type ComplexMap = { source: string; license: string; center: XY; axis: number; shapes: ComplexShape[] }
export const complexFrom = (source: string): ComplexMap => JSON.parse(source)
