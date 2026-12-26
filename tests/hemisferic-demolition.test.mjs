import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { hemisfericSite } from '../src/mission/hemisferic.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { demolish } from './support/models.mjs'

await R.init()

test('guided crane strikes can demolish the full-size Hemisfèric', () => {
  const sim = new Simulation(hemisfericSite)
  try {
    demolish(sim, 60 * 420)
    assert.equal(sim.structure.progress, 100)
  } finally { sim.dispose() }
})
