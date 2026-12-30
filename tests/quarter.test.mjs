import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { contains } from '../src/geo/projection.ts'
import { ajuntamentFrame } from '../src/mission/ajuntament.ts'
import { BOUS, bousFrame } from '../src/mission/bous.ts'
import { toComplex } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { NORD, nordFrame, vault } from '../src/mission/nord.ts'
import { LOW, QUARTER, RING, SEATS, TALL, TORERO, within } from '../src/mission/quarter.ts'
import { QuarterView } from '../src/view/quarter.ts'
import { World } from '../src/mission/world.ts'
import { bounds, demolish } from './support/models.mjs'
import { city, quarter } from './support/city.mjs'
import { net, town } from './support/traffic.mjs'

await R.init()
const parts = (id) => PLACEMENTS.find((p) => p.id === id).site.generate()

test('the shed keeps its published height at springing and crown, and its length and width', () => {
  assert.ok(Math.abs(vault((-19.5 + 26.2) / 2) - NORD.crown) < 0.01)
  assert.ok(Math.abs(vault(26.2) - NORD.springing) < 0.05)
  const all = parts('nord'), roof = bounds(all.filter((p) => p.kind === 'roof'))
  assert.ok(Math.abs(roof.z[1] - roof.z[0] - NORD.span) < 1.5, String(roof.z))
  assert.ok(Math.abs(roof.x[1] - roof.x[0] - NORD.shed) < 3, String(roof.x))
  const front = bounds(all.filter((p) => p.pos.x > -4 && p.pos.y > 5))
  assert.ok(Math.abs(front.z[1] - front.z[0] - NORD.front) < 1.5, String(front.z))
})
test('the bullring has 48 sides, 384 arches and a ring of 52 m', () => {
  assert.equal(BOUS.sides * 2 * (BOUS.floors.length - 1), BOUS.arches)
  const all = parts('bous'), b = bounds(all)
  assert.ok(Math.abs(b.x[1] - b.x[0] - BOUS.radius * 2) < 1.6 && Math.abs(b.z[1] - b.z[0] - BOUS.radius * 2) < 1.6)
  const top = all.reduce((n, p) => (p.look.skins ?? []).reduce((k, { solid: { vertices } }) => vertices.reduce((m, y, i) => (i % 3 === 1 ? Math.max(m, y + p.pos.y) : m), k), n), 0)
  assert.ok(top >= 17 && top < 18, String(top))
  for (const p of all) for (let i = 0; i < p.solid.vertices.length; i += 3) {
    const r = Math.hypot(p.solid.vertices[i] + p.pos.x + BOUS.radius, p.solid.vertices[i + 2] + p.pos.z)
    assert.ok(r > BOUS.ring, `part ${p.id} over the sand`)
  }
})
// With the neighbours of the real map around, which leave the crane little room.
for (const id of ['nord', 'bous']) test(`${id}: the crane alone clears it and little stays up`, () => {
  const { sim } = new World(town, 0, PLACEMENTS.filter((p) => p.id === id))
  try {
    demolish(sim, 60 * 520)
    assert.equal(sim.structure.progress, 100)
    const up = sim.structure.parts.filter((p) => { const t = sim.bodies[p.id]?.translation(); return t && p.pos.y > 5 && Math.hypot(t.x - p.pos.x, t.y - p.pos.y, t.z - p.pos.z) < 1.5 })
    assert.ok(up.length < 8, `${up.length} in place`)
  } finally { sim.dispose() }
})
test('both landmarks take the place of the plain blocks, and nothing else is lost', () => {
  for (const [f, x, z] of [[nordFrame, -100, 0], [nordFrame, -9, 15], [bousFrame, -BOUS.radius, 0], [bousFrame, -10, 0]])
    assert.ok(!city.blocks.some((b) => contains([...b.ring, b.ring[0]], toComplex(f, x, z))))
  assert.ok(!city.trees.some(within))
  assert.equal(new Set(city.blocks.map((b) => b.seed)).size, city.blocks.length)
})
test('the buildings of the carrer de Xàtiva are found on the map with their crowns on them', () => {
  assert.equal(quarter.length, QUARTER.length)
  for (const { style, block } of quarter) for (const c of style.crown ?? []) assert.ok(contains([...block.ring, block.ring[0]], toComplex(ajuntamentFrame, c.x, c.z)), style.name)
})
test('the square leaves room for the cranes, lanes stay clear and only the statue stops machines', () => {
  const at = (x, z) => toComplex(nordFrame, x, z)
  for (const id of ['nord', 'bous']) { const p = PLACEMENTS.find((q) => q.id === id); for (let z = -30; z <= 30; z += 10) assert.ok(!town.push(...toComplex(p, p.site.rig.startX ?? p.site.rig.machineX, z), 3), `${id} ${z}`) }
  assert.ok(town.push(...at(TORERO.x, TORERO.z), 1))
  for (const [x, z] of [...TALL, ...LOW, ...SEATS]) {
    const p = at(x, z)
    for (const l of net.around(...p, 6)) assert.ok(l.path.near(...p).d > 1.8, `${x}, ${z} in a lane`)
    assert.ok(!town.push(...p, 0.3) && !within(p), `${x}, ${z} inside something`)
  }
  assert.ok(Math.hypot(TORERO.x - RING[0], TORERO.z - RING[1]) > BOUS.radius + 2)
})
test('lamps give way and come back', () => {
  const v = new QuarterView(), p = toComplex(nordFrame, ...TALL[0])
  assert.equal(v.fell(...p, 2), true)
  assert.equal(v.fell(...p, 2), false)
  v.restore()
  assert.equal(v.fell(...p, 2), true)
})
