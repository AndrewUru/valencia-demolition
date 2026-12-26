import type { XY } from './projection.ts'

export type ComplexShape = { osm: number; kind: string; height?: number; ring: XY[] }
export type ComplexMap = { source: string; license: string; center: XY; axis: number; shapes: ComplexShape[] }
export const complexFrom = (source: string): ComplexMap => JSON.parse(source)
