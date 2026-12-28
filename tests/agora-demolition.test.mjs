import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { agoraSite } from '../src/mission/agora.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { demolish } from './support/models.mjs'

await R.init()
test('assisted crane can demolish the whole of the Àgora', () => {
  const sim = new Simulation(agoraSite)
  try {
    demolish(sim, 60 * 1200)
    assert.equal(sim.structure.progress, 100)
    assert.ok(sim.contacts > 0)
  } finally { sim.dispose() }
})
