import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { MUSEU, generateMuseu, museuFrame, museuSite } from '../src/mission/museu.ts'
import { toComplex } from '../src/mission/frame.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached } from '../src/physics/structure.ts'
import { neutral } from '../src/physics/excavator.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()

test('Museu uses the measured roof footprint and published height, with a bounded piece budget', () => {
  const parts = generateMuseu(), roof = bounds(parts.filter((p) => p.kind === 'roof'))
  assert.ok(parts.length <= 200)
  assert.equal(parts.filter((p) => p.kind === 'roof').length, 2 * MUSEU.bays)
  assert.equal(parts.filter((p) => p.kind === 'window').length, 2 * MUSEU.bays)
  const [west, north] = toComplex(museuFrame, roof.x[0], roof.z[0])
  const [east, south] = toComplex(museuFrame, roof.x[1], roof.z[1])
  assert.ok(Math.abs(west - 105) < 0.1 && Math.abs(east - 319) < 0.1)
  assert.ok(Math.abs(north + 58) < 0.5 && Math.abs(south + 10) < 0.5)
  assert.ok(Math.abs(bounds(parts).y[1] - 55) < 0.01)
  const glass = bounds(parts.filter((p) => p.material === 'glass'))
  assert.ok(Math.abs(toComplex(museuFrame, 0, glass.z[0])[1] + 96) < 0.3)
})

test('Museu has valid convex hulls and an acyclic support graph; losing a tree drops its branches and floors', () => {
  const sim = new Simulation(museuSite)
  try {
    const parts = sim.structure.parts
    for (const p of parts) {
      assert.ok(p.solid.vertices.every(Number.isFinite), `part ${p.id}`)
      assert.ok(volume(p.solid) > 0, `part ${p.id} faces inwards`)
      assert.ok(p.supports.every((id) => id >= 0 && id < p.id))
      assert.ok(p.needed <= p.supports.length)
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const trees = parts.filter((p) => p.kind === 'column' && !p.needed && p.size.y > 28)
    assert.equal(trees.length, 5)
    const tree = trees[2]
    const carried = parts.filter((p) => p.supports.length === 1 && p.supports[0] === tree.id)
    sim.structure.impact(tree.id, tree.pos, 2)
    for (let i = 0; i < 160; i++) sim.step()
    assert.ok(carried.length >= 4 && carried.every((p) => !attached(p)))
  } finally { sim.dispose() }
})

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

test('excavator drives from its spawn around the east end and damages the south arcade', () => {
  const sim = new Simulation(museuSite)
  try {
    sim.selectExcavator(true)
    const e = sim.excavator, waypoints = [[8, 44], [-11, 44]]
    let stage = 0
    for (let i = 0; i < 2400 && stage < waypoints.length; i++) {
      const [x, z] = waypoints[stage], distance = Math.hypot(x - e.x, z - e.z)
      if (distance < 0.6) { stage++; continue }
      const angle = Math.atan2(z - e.z, e.x - x)
      const error = Math.atan2(Math.sin(angle - e.heading), Math.cos(angle - e.heading))
      sim.step(undefined, {
        ...neutral, steer: Math.max(-1, Math.min(1, error * 3)),
        throttle: Math.abs(error) < 0.2 ? Math.min(1, distance) : 0,
      })
    }
    assert.equal(stage, waypoints.length)
    for (let i = 0; i < 30; i++) sim.step(undefined, neutral)
    for (let i = 0; i < 300 && !sim.structure.detached; i++) {
      if (!e.timer) e.scoop()
      sim.step(undefined, neutral)
    }
    assert.ok(e.strikes > 0 && sim.structure.detached > 0)
  } finally { sim.dispose() }
})
