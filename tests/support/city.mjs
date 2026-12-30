import { readFileSync } from 'node:fs'
import { cityFrom, solids } from '../../src/geo/city.ts'
import { complexFrom } from '../../src/geo/complex.ts'
import { MOATS } from '../../src/mission/landmarks.ts'
import { fronts, OBSTACLES } from '../../src/mission/plaza.ts'
import { QUARTER, QUARTER_OBSTACLES, vacate } from '../../src/mission/quarter.ts'
import { underpassesFrom } from '../../src/geo/underpass.ts'
import { piers, riverFrom, sink } from '../../src/geo/river.ts'

const read = (name) => readFileSync(new URL('../../src/geo/' + name, import.meta.url), 'utf8')
export const complex = complexFrom(read('arts.json'))
export const city = vacate(cityFrom(read('city.json')))
export const square = fronts(city), quarter = fronts(city, QUARTER)
export const blocks = [...city.blocks, ...solids(complex)]
export const river = riverFrom(read('river.json')), sunk = sink(city, river)
export const passes = underpassesFrom(read('underpasses.json'))
/** Everything the game puts in the way, with the riverbed below the streets. */
export const terrain = { river, passes, bounds: city.bounds, blocks: [...sunk.blocks, ...solids(complex), ...piers(river), ...MOATS, ...OBSTACLES, ...QUARTER_OBSTACLES] }
