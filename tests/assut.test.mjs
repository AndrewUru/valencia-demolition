import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { complexFrom } from '../src/geo/complex.ts'
import { contains } from '../src/geo/projection.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { toComplex } from '../src/mission/frame.ts'
import { ASSUT, assutModel, assutSite, pylonPoint, roadAt } from '../src/mission/assut.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()

test('bridge matches its published dimensions in metres', () => {
  const { parts, ties } = assutModel()
  const deck = bounds(parts.filter((p) => p.kind === 'floor' && p.pos.x < 0 && p.pos.x > -180))
  assert.ok(Math.abs(deck.x[1] - deck.x[0] - 180) < 0.2)
  assert.ok(Math.abs(deck.z[1] - deck.z[0] - 39.2) < 0.2)
  const tip = bounds(parts.filter((p) => p.kind === 'floor' && p.pos.x > -10 && p.pos.x < 0))
  assert.ok(Math.abs(tip.z[1] - tip.z[0] - 35.5) < 0.4)
  assert.ok(Math.abs(deck.y[1] - ASSUT.deck) < 0.01)
  assert.equal(pylonPoint(1)[1] - ASSUT.deck, 117)
  assert.ok(Math.abs(bounds(parts).y[1] - ASSUT.deck - 117) < 1)
  assert.equal(ties.filter((t) => t.socket).length, 29)
  assert.equal(ties.filter((t) => !t.socket).length, 4)
  assert.ok(ties.filter((t) => t.socket).every((t) => t.from[2] === 0 && t.to[2] === 0))
})

test('access viaducts run at street level into both squares and follow the mapped bridge', () => {
  const map = complexFrom(readFileSync(new URL('../src/geo/arts.json', import.meta.url), 'utf8'))
  const frame = PLACEMENTS.find((p) => p.id === 'assut')
  const ring = map.shapes.find((s) => s.kind === 'assut').ring
  const deck = bounds(assutModel().parts.filter((p) => p.kind === 'floor'))
  assert.ok(Math.abs(deck.x[1] - ASSUT.north) < 0.1 && Math.abs(deck.x[0] + 180 + ASSUT.south) < 0.1)
  for (const [x, square] of [[ASSUT.north, [445.9, -324.6]], [-180 - ASSUT.south, [367.7, 174.1]]]) {
    assert.ok(roadAt(x) > 0 && roadAt(x) < 0.5)
    const inside = x - Math.sign(x) * 3
    for (const z of [-14, 0, 14]) assert.ok(contains(ring, toComplex(frame, inside, z)), `${x},${z}`)
    const mapped = map.shapes.filter((s) => s.kind === 'roundabout')
      .find((s) => Math.hypot(s.ring[0][0] - square[0], s.ring[0][1] - square[1]) < 1)
    const end = toComplex(frame, x, 0)
    const gap = Math.hypot(end[0] - square[0], end[1] - square[1]) - mapped.width
    assert.ok(gap > 0 && gap < 20, `gap to the square: ${gap}`)
  }
  for (const x of [0, -90, -180]) assert.equal(roadAt(x), ASSUT.deck)
  for (const name of ['Centro Comercial El Saler', 'El Corte Inglés']) {
    const s = map.shapes.find((v) => v.name === name)
    assert.ok(s?.kind === 'building' && s.height > 0, name)
  }
  assert.ok(map.shapes.some((s) => s.kind === 'building' && s.height === 95))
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
    const main = parts.filter((p) => p.kind === 'floor' && p.pos.x > -ASSUT.span && p.pos.x < 0)
    assert.ok(main.every((p) => p.state === 'falling' || p.state === 'rubble'))
  } finally { sim.dispose() }
})

test('assisted crane can demolish the full-size bridge', () => {
  const sim = new Simulation(assutSite)
  try {
    demolish(sim, 60 * 600)
    assert.equal(sim.structure.progress, 100)
  } finally { sim.dispose() }
})
