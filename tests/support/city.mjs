import { readFileSync } from 'node:fs'
import { cityFrom, solids } from '../../src/geo/city.ts'
import { complexFrom } from '../../src/geo/complex.ts'

const read = (name) => readFileSync(new URL('../../src/geo/' + name, import.meta.url), 'utf8')
export const complex = complexFrom(read('arts.json'))
export const city = cityFrom(read('city.json'))
export const blocks = [...city.blocks, ...solids(complex)]
