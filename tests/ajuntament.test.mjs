import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { contains } from '../src/geo/projection.ts'
import { AJUNTAMENT, ajuntamentFrame as frame } from '../src/mission/ajuntament.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { BENCHES, FOUNTAIN, FRONTS, KIOSKS, LAMPS, TREES, VINATEA } from '../src/mission/plaza.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { bounds, demolish, volume } from './support/models.mjs'
import { PlazaView } from '../src/view/plaza.ts'
import { square } from './support/city.mjs'
import { net, town } from './support/traffic.mjs'

await R.init()
const site = PLACEMENTS.find((p) => p.id === 'ajuntament').site
const at = (x, z) => toComplex(frame, x, z)

test('the town hall keeps the published length of its front and the estimated height of the tower', () => {
  const parts = site.generate(), front = bounds(parts.filter((p) => p.pos.x > -15 && p.pos.y < 20)), all = bounds(parts)
  assert.ok(Math.abs(front.z[1] - front.z[0] - AJUNTAMENT.facade) < 1)
  assert.ok(Math.abs(all.y[1] - AJUNTAMENT.spire) < 0.5, String(all.y[1]))
  for (const p of parts) assert.ok(volume(p.solid) > 0, `part ${p.id}`)
})

test('once cleared, the town hall does not stay up', () => {
  const sim = new Simulation(site)
  try {
    demolish(sim, 60 * 300)
    for (let i = 0; i < 300; i++) sim.step()
    assert.equal(sim.structure.progress, 100)
    const left = sim.structure.parts.map((p) => ({ from: p.pos, at: sim.bodies[p.id]?.translation() })).filter((p) => p.at)
    const upright = left.filter(({ from, at }) => from.y > 4 && Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) < 1.5)
    assert.ok(left.length > 40 && upright.length < 12, `${upright.length} of ${left.length} in place`)
  } finally { sim.dispose() }
})

test('the fountain and the monument stop machines; the square around them is open', () => {
  assert.ok(town.push(...at(FOUNTAIN.x, FOUNTAIN.z), 1.5))
  assert.ok(town.push(...at(FOUNTAIN.x - 9, FOUNTAIN.z), 1.5))
  assert.ok(town.push(...at(VINATEA.x, VINATEA.z), 1.5))
  assert.ok(!town.push(...at(FOUNTAIN.x - 13, FOUNTAIN.z), 1.5))
  for (let z = -40; z <= 40; z += 4) assert.ok(!town.push(...at(site.rig.machineX, z), 3), `crane at ${z}`)
})

test('nothing on the square stands in a lane or inside a building', () => {
  for (const [name, list, gap] of [['stall', KIOSKS, 4], ['lamp', LAMPS, 2], ['bench', BENCHES, 2], ['tree', TREES, 2]]) for (const [x, z] of list) {
    const p = at(x, z)
    for (const l of net.around(...p, 8)) assert.ok(l.path.near(...p).d > gap, `${name} at ${x}, ${z}`)
    assert.ok(!town.push(...p, 0.3), `${name} at ${x}, ${z} inside something`)
  }
})

test('every building around the square is found on the map, once, with its turrets on it', () => {
  assert.equal(square.length, FRONTS.length)
  assert.equal(new Set(square.map((f) => f.block)).size, FRONTS.length)
  for (const { style, block } of square) {
    assert.equal(block.height, style.height)
    for (const c of style.crown ?? []) assert.ok(contains([...block.ring, block.ring[0]], at(c.x, c.z)), style.name)
    const [x, z] = toLocal(frame, ...block.ring[0])
    assert.ok(Math.hypot(x - 50, z) < 200, style.name)
  }
})

test('stalls and lamps give way to a machine and return when the city is rebuilt', () => {
  const view = new PlazaView(), [x, z] = KIOSKS[0]
  assert.equal(view.fell(...at(x + 12, z - 30), 1), false)
  assert.equal(view.fell(...at(x, z), 2), true)
  assert.equal(view.fell(...at(x, z), 2), false)
  assert.equal(view.fell(...at(...LAMPS[0]), 1), true)
  view.replant()
  assert.equal(view.fell(...at(x, z), 2), true)
  assert.equal(view.fell(5000, 5000, 5), false)
})
