import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { generateAssut } from '../src/mission/assut.ts'
import { Simulation } from '../src/physics/simulation.ts'

await R.init()

test('bridge starts intact, has supported deck sections and a supported mast', () => {
  const parts = generateAssut()
  assert.equal(parts.filter((p) => p.kind === 'floor').length, 4)
  const mast = parts.find((p) => p.kind === 'roof')
  assert.ok(mast && mast.supports.length && parts[mast.supports[0]].kind === 'floor')
  assert.ok(parts.every((p) => p.supports.every((id) => id < p.id)))
  const sim = new Simulation(parts)
  try {
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const deck = parts[mast.supports[0]]
    sim.structure.impact(deck.id, deck.pos, 5)
    for (let i = 0; i < 200; i++) sim.step()
    assert.notEqual(mast.state, 'intact')
    assert.ok(generateAssut().every((p) => p.state === 'intact'))
  } finally { sim.dispose() }
})

test('assisted crane can demolish every bridge section', () => {
  const sim = new Simulation(generateAssut())
  try {
    let previous = -1
    for (let i = 0; i < 5000 && sim.structure.progress < 100; i++) {
      if (!sim.crane.timer && !sim.crane.aiming) {
        if (sim.structure.progress === previous) {
          sim.aim()
          previous = -1
        } else {
          previous = sim.structure.progress
          sim.crane.swing()
        }
      }
      sim.step()
      sim.drain()
    }
    assert.equal(sim.structure.progress, 100)
  } finally { sim.dispose() }
})
