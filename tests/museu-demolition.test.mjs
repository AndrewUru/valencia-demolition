import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { museuSite } from '../src/mission/museu.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { demolish } from './support/models.mjs'

await R.init()
test('Museu crane can aim at the 55 m crest and demolish every piece through real contacts', () => {
  const sim = new Simulation(museuSite)
  try {
    sim.crane.aimAt(55, 0, 8)
    for (let i = 0; i < 400 && sim.crane.aiming; i++) sim.step()
    assert.ok(!sim.crane.aiming)
    assert.ok(Math.abs(sim.crane.length - (Math.hypot(74 - 55, 8) + 0.58)) < 0.001)
    demolish(sim, 60 * 1000)
    assert.equal(sim.structure.progress, 100)
    assert.equal(sim.structure.detached, sim.structure.parts.length)
    assert.ok(sim.contacts > 0)
  } finally { sim.dispose() }
})
