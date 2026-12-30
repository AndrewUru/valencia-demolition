import { dist } from '../src/geo/projection.ts'
import { packRoads, roadsFrom } from '../src/geo/roads.ts'
import { Underpasses, type UnderpassMap } from '../src/geo/underpass.ts'
import { Network } from '../src/traffic/network.ts'

type Streets = { source: string; license: string; names: string[]; links: string; base?: number }

/** Both importers build the same network. Surface IDs stay fixed, and each
 * direction through a tunnel gets exactly one link after the surface streets. */
export function assembleRoads(roads: Streets, map: UnderpassMap) {
  const links = roadsFrom(JSON.stringify(roads)), base = roads.base ?? links.length
  if (!Number.isInteger(base) || base < 1 || base > links.length) throw Error('Red de superficie incompleta')
  const streets = links.slice(0, base), names = [...roads.names]
  const raw = streets.map((l) => ({
    ...l, name: names.indexOf(l.name), speed: Math.round(l.speed * 3.6), next: l.next.filter((n) => n < base),
  }))
  const passes = new Underpasses(structuredClone(map))
  for (const { name, map: b } of passes.bores) {
    const { line, street, speed, lanes } = b
    if (!street || !Number.isInteger(speed) || speed <= 0) throw Error(`Faltan datos de circulación en ${name}`)
    const feed = streets.filter((l) => dist(l.line.at(-1)!, line[0]) < 0.5)
    const next = streets.filter((l) => dist(l.line[0], line.at(-1)!) < 0.5)
    if (!feed.length || !next.length || feed.some((l) => l.to !== feed[0].to) || next.some((l) => l.from !== next[0].from)) {
      throw Error(`No se puede enlazar ${name} desde ${street}. Revisa las bocas antes de sustituir la red.`)
    }
    const id = raw.length
    raw.push({
      id, name: names.includes(street) ? names.indexOf(street) : names.push(street) - 1,
      from: feed[0].to, to: next[0].from, lanes, both: false, speed, rank: 4, next: next.map((l) => l.id), line,
    })
    for (const l of feed) raw[l.id].next.push(id)
  }
  const packed = packRoads(raw)
  // Recompute stop lines and conflicts with the final geometry, including elevations.
  const detail = new Network(passes.bind(roadsFrom(JSON.stringify({ names, links: packed })))).detail()
  return { source: roads.source, license: roads.license, names, links: packed, detail, base }
}
