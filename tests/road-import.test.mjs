import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assembleRoads } from '../scripts/road-network.ts'
import { packRoads, roadsFrom } from '../src/geo/roads.ts'
import { Underpasses } from '../src/geo/underpass.ts'

const read = (file) => readFileSync(new URL('../src/geo/' + file + '.json', import.meta.url), 'utf8')
const map = JSON.parse(read('underpasses')), stored = JSON.parse(read('roads'))
const all = roadsFrom(JSON.stringify(stored))
const base = all.slice(0, stored.base).map((l) => ({
  ...l, name: stored.names.indexOf(l.name), speed: Math.round(l.speed * 3.6), next: l.next.filter((n) => n < stored.base),
}))
const surface = { source: stored.source, license: stored.license, names: stored.names, links: packRoads(base) }

test('a surface-only import reproduces both tunnel directions and the full traffic network offline', () => {
  const built = assembleRoads(surface, map)
  // Includes every turn, both speeds, stop lines and conflicts, not just the link count.
  for (const key of Object.keys(stored)) assert.ok(JSON.stringify(built[key]) === JSON.stringify(stored[key]), key)
})

test('repeating the merge never duplicates a bore and a new street can shift its index', () => {
  const line = [[0, 0], [300, 0]]
  const tunnel = { passes: [{ id: 'test', name: 'Piloto', bores: [{
    link: 2, ways: [], street: 'Entrada', speed: 40, lanes: 1, half: 3, line, covered: [120, 180],
    knots: [[0, 0], [30, 0], [120, -5], [180, -5], [270, 0], [300, 0]], survey: [],
  }] }] }
  const link = (from, to, line) => ({ name: 0, from, to, lanes: 1, both: false, speed: 30, rank: 2, line, next: [] })
  const raw = [link(0, 1, [[-100,0],[0,0]]), link(2, 3, [[300,0],[400,0]]), link(4, 5, [[150,-30],[150,30]])]
  const built = assembleRoads({ ...surface, names: ['Calle'], links: packRoads(raw) }, tunnel)
  assert.deepEqual(assembleRoads(built, tunnel), built)
  assert.equal(tunnel.passes[0].bores[0].link, 2)
  const links = new Underpasses(tunnel).bind(roadsFrom(JSON.stringify(built)))
  assert.equal(links.length, 4)
  assert.equal(links[2].bore, undefined)
  assert.equal(links[3].bore.map.link, 3)
  assert.deepEqual(links[0].next, [3])
  assert.deepEqual(links[3].next, [1])
  assert.equal(links[3].speed, 40 / 3.6)
})

test('missing portals and stale indices fail before writing or assigning an unrelated street', () => {
  const invalid = structuredClone(map)
  invalid.passes[0].bores[0].line[0] = [100000, 100000]
  assert.throws(() => assembleRoads(surface, invalid), /No se puede enlazar/)
  assert.throws(() => new Underpasses(invalid).bind(all), /Pasos inferiores sin su red/)
  assert.ok(all.every((l) => !l.bore))
})
