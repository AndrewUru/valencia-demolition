import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { ASSUT, assutModel, assutSite, pylonPoint } from '../src/mission/assut.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()

test('bridge matches its published dimensions in metres', () => {
  const { parts, ties } = assutModel()
  const deck = bounds(parts.filter((p) => p.kind === 'floor'))
  assert.ok(Math.abs(deck.x[1] - deck.x[0] - 180) < 0.2)
  assert.ok(Math.abs(deck.z[1] - deck.z[0] - 39.2) < 0.2)
  const tip = bounds(parts.filter((p) => p.kind === 'floor' && p.pos.x > -10))
  assert.ok(Math.abs(tip.z[1] - tip.z[0] - 35.5) < 0.4)
  assert.ok(Math.abs(deck.y[1] - ASSUT.deck) < 0.01)
  assert.equal(pylonPoint(1)[1] - ASSUT.deck, 117)
  assert.ok(Math.abs(bounds(parts).y[1] - ASSUT.deck - 117) < 1)
  assert.equal(ties.filter((t) => t.socket).length, 29)
  assert.equal(ties.filter((t) => !t.socket).length, 4)
  assert.ok(ties.filter((t) => t.socket).every((t) => t.from[2] === 0 && t.to[2] === 0))
})

test('bridge stands, its solids are sound and its deck hangs from the pylon', () => {
  const sim = new Simulation(assutSite)
  try {
    const parts = sim.structure.parts
    for (const p of parts) {
      assert.ok(p.solid.vertices.every(Number.isFinite), `part ${p.id}`)
      assert.ok(volume(p.solid) > 0, `part ${p.id} (${p.kind}) is inside out`)
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const foot = parts.find((p) => p.kind === 'column' && p.material === 'steel')
    sim.structure.impact(foot.id, foot.pos, 5)
    for (let i = 0; i < 400; i++) sim.step()
    const main = parts.filter((p) => p.kind === 'floor' && p.pos.x > -ASSUT.span)
    assert.ok(main.every((p) => p.state === 'falling' || p.state === 'rubble'))
  } finally { sim.dispose() }
})

test('assisted crane can demolish the full-size bridge', () => {
  const sim = new Simulation(assutSite)
  try {
    demolish(sim, 60 * 300)
    assert.equal(sim.structure.progress, 100)
  } finally { sim.dispose() }
})
