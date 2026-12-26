import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { complexFrom } from '../src/geo/complex.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'
import { montolivetFrame, montolivetSite } from '../src/mission/montolivet.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { demolish, volume } from './support/models.mjs'

await R.init()

test('Montolivet follows its mapped outline from bank to bank', () => {
  const map = complexFrom(readFileSync(new URL('../src/geo/arts.json', import.meta.url), 'utf8'))
  const ring = map.shapes.find((s) => s.kind === 'montolivet').ring
  const points = montolivetSite.generate().filter((p) => p.kind === 'floor').flatMap((p) => {
    const out = []
    for (let i = 0; i < p.solid.vertices.length; i += 3)
      out.push(toComplex(montolivetFrame, p.pos.x + p.solid.vertices[i], p.pos.z + p.solid.vertices[i + 2]))
    return out
  })
  const range = (list, k) => [Math.min(...list.map((p) => p[k])), Math.max(...list.map((p) => p[k]))]
  for (const k of [0, 1]) {
    const model = range(points, k), mapped = range(ring, k)
    assert.ok(Math.abs(model[0] - mapped[0]) < 2, `${model} ${mapped}`)
    // The eastern stairs reach beyond the roadway in the outline.
    assert.ok(Math.abs(model[1] - (k ? mapped[1] : -85.2)) < 2, `${model} ${mapped}`)
  }
  const [x, z] = toLocal(montolivetFrame, ...toComplex(montolivetFrame, -40, 12))
  assert.ok(Math.abs(x + 40) < 1e-9 && Math.abs(z - 12) < 1e-9)
})

test('Montolivet stands with sound solids, and a hub carries its curved deck', () => {
  const sim = new Simulation(montolivetSite)
  try {
    const parts = sim.structure.parts
    for (const p of parts) {
      assert.ok(p.solid.vertices.every(Number.isFinite), `part ${p.id}`)
      assert.ok(volume(p.solid) > 0, `part ${p.id} (${p.kind}) is inside out`)
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const leg = parts.find((p) => p.kind === 'column' && p.supports.length)
    const hub = parts[leg.supports[0]]
    hub.state = 'loose'
    sim.structure.propagate()
    for (let i = 0; i < 200; i++) sim.step()
    const carried = parts.filter((p) => p.kind === 'floor' && p.supports.includes(leg.id))
    assert.ok(carried.length && carried.every((p) => p.state === 'falling' || p.state === 'rubble'))
  } finally { sim.dispose() }
})

test('assisted crane can demolish the whole of Montolivet', () => {
  const sim = new Simulation(montolivetSite)
  try {
    demolish(sim, 60 * 600)
    assert.equal(sim.structure.progress, 100)
  } finally { sim.dispose() }
})
