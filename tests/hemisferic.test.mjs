import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { generateHemisferic } from '../src/mission/hemisferic.ts'
import { Simulation } from '../src/physics/simulation.ts'

await R.init()

test('prototype is a fresh, supported structure without spontaneous collapse', () => {
  const parts = generateHemisferic()
  assert.equal(parts.filter((p) => p.kind === 'roof').length, 4)
  for (const p of parts) assert.ok(p.supports.every((id) => id < p.id))
  const sim = new Simulation(parts)
  try {
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const root = parts.find((p) => p.kind === 'column')
    sim.structure.impact(root.id, root.pos, 5)
    for (let i = 0; i < 200; i++) sim.step()
    assert.ok(sim.structure.progress > 0)
    assert.ok(generateHemisferic().every((p) => p.state === 'intact'))
  } finally { sim.dispose() }
})

test('crane can physically strike the prototype', () => {
  const sim = new Simulation(generateHemisferic())
  try {
    sim.aim()
    for (let i = 0; i < 200; i++) sim.step()
    assert.ok(sim.crane.swing())
    for (let i = 0; i < 150; i++) sim.step()
    assert.ok(sim.structure.progress > 0)
    assert.ok(sim.drain().some((event) => event.hit))
  } finally { sim.dispose() }
})

test('guided crane strikes can demolish every bay', () => {
  const sim = new Simulation(generateHemisferic())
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
