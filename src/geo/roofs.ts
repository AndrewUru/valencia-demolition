import source from './roofs.json' with { type: 'json' }
import type { Block } from './city.ts'

export type RoofRecord = { color: number; slot: number; confidence: number }
type RoofSource = {
  version: number
  records: number[][]
  atlas: { size: number; cell: number; columns: number; interior: number; image: string }
}

/** Geometry identity, not an array index: importing a different city cannot shuffle roof photos. */
export function roofKey({ height, ring }: Pick<Block, 'height' | 'ring'>) {
  let key = 2166136261
  const add = (n: number) => { key = Math.imul(key ^ n, 16777619) >>> 0 }
  add(Math.round(height * 2)); add(ring.length)
  for (const [x, z] of ring) { add(Math.round(x * 5)); add(Math.round(z * 5)) }
  return key
}

export class RoofCatalog {
  private records = new Map<number, RoofRecord>()
  readonly atlas: RoofSource['atlas']
  constructor(data: RoofSource) {
    if (data.version !== 1) throw Error('Unsupported roof data version')
    this.atlas = data.atlas
    for (const [key, color, slot, confidence] of data.records) this.records.set(key, { color, slot, confidence })
  }
  get(block: Pick<Block, 'height' | 'ring'>) { return this.records.get(roofKey(block)) }
  /** Source patches have world +z down the image; Three textures have +v upwards. */
  uv(record: RoofRecord, x: number, z: number, bounds: [number, number, number, number]): [number, number] {
    const [x0, x1, z0, z1] = bounds, { columns, cell, interior, size } = this.atlas
    const u = Math.max(0, Math.min(1, (x - x0) / Math.max(.01, x1 - x0)))
    const v = Math.max(0, Math.min(1, (z - z0) / Math.max(.01, z1 - z0)))
    return [((record.slot % columns) * cell + 1.5 + u * (interior - 1)) / size,
      1 - (Math.floor(record.slot / columns) * cell + 1.5 + v * (interior - 1)) / size]
  }
}

export const roofCatalog = new RoofCatalog(source)
