import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { generateHemisferic, HEMISFERIC, hemisfericSite } from '../src/mission/hemisferic.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { bounds, volume } from './support/models.mjs'

await R.init()

test('Hemisfèric matches its reference dimensions in metres', () => {
  const parts = generateHemisferic()
  const b = bounds(parts)
  assert.ok(Math.abs(b.x[1] - b.x[0] - HEMISFERIC.length) < 2)
  assert.ok(Math.abs(b.z[1] - b.z[0] - HEMISFERIC.width) < 1.5)
  assert.ok(Math.abs(b.y[1] - HEMISFERIC.height) < 0.5 && b.y[0] >= 0)
  const dome = bounds(parts.filter((p) => p.kind === 'pier'))
  assert.ok(Math.abs(dome.x[1] - dome.x[0] - HEMISFERIC.dome) < 0.5)
  assert.ok(Math.abs(dome.z[1] - dome.z[0] - HEMISFERIC.dome) < 1)
})

test('every solid is closed, faces outwards and collides with its own hull', () => {
  const sim = new Simulation(hemisfericSite)
  try {
    for (const p of sim.structure.parts) {
      assert.ok(p.solid.vertices.every(Number.isFinite), `part ${p.id}`)
      assert.ok(volume(p.solid) > 0, `part ${p.id} (${p.kind}) is inside out`)
      assert.ok(p.supports.every((id) => id < p.id))
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
  } finally { sim.dispose() }
})

test('Hemisfèric stands on its own, and losing a gate brings down what it carries', () => {
  const sim = new Simulation(hemisfericSite)
  try {
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const parts = sim.structure.parts
    const gate = parts.find((p) => p.kind === 'sill')
    const shade = parts.find((p) => p.supports.includes(gate.id))
    sim.structure.impact(gate.id, gate.pos, 0.3)
    for (let i = 0; i < 120; i++) sim.step()
    assert.notEqual(shade.state, 'intact')
    assert.ok(sim.structure.progress > 0 && sim.structure.progress < 30)
    assert.ok(generateHemisferic().every((p) => p.state === 'intact'))
  } finally { sim.dispose() }
})
