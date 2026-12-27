import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { complexFrom } from '../src/geo/complex.ts'
import { AGORA, agoraFrame, agoraSite, eaveAt, generateAgora } from '../src/mission/agora.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'
import { neutral } from '../src/physics/excavator.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached } from '../src/physics/structure.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()

test('Àgora keeps its published height and follows its mapped outline', () => {
  const map = complexFrom(readFileSync(new URL('../src/geo/arts.json', import.meta.url), 'utf8'))
  const parts = generateAgora(), all = bounds(parts)
  assert.ok(parts.length <= 190)
  assert.ok(Math.abs(all.y[1] - AGORA.crest) < 1, `${all.y}`)
  assert.ok(Math.abs(all.z[1] - all.z[0] - AGORA.width) < 1.5, `${all.z}`)
  for (const [x, z] of map.shapes.find((s) => s.kind === 'agora').ring) {
    const [a, b] = toLocal(agoraFrame, x, z), model = eaveAt(Math.max(-AGORA.half, Math.min(AGORA.half, a + AGORA.half)))[2]
    assert.ok(Math.abs(Math.abs(b) - model) < 3, `${x},${z}: ${Math.abs(b)} against ${model}`)
  }
  // Machines work beside the Pont de l'Assut de l'Or, never across its deck.
  const bridge = map.shapes.find((s) => s.kind === 'assut').ring.map((p) => p[0])
  assert.ok(toComplex(agoraFrame, -AGORA.half, agoraSite.area.zMax)[0] > Math.min(...bridge))
})

test('Àgora stands with sound solids; losing both flanks brings down the glazing and the crest', () => {
  const sim = new Simulation(agoraSite)
  try {
    const parts = sim.structure.parts
    for (const p of parts) {
      assert.ok(volume(p.solid) > 0, `part ${p.id} (${p.kind}) is inside out`)
      assert.ok(p.supports.every((id) => id >= 0 && id < p.id) && p.needed <= p.supports.length)
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const crest = parts.filter((p) => p.pos.y > 45)
    assert.ok(crest.length >= 20)
    for (const p of parts.filter((p) => p.kind === 'column')) p.state = 'loose'
    sim.structure.propagate()
    for (let i = 0; i < 240; i++) sim.step()
    assert.ok(crest.every((p) => !attached(p)))
    // The bows stand on their own feet.
    assert.ok(parts.slice(-12).every(attached))
  } finally { sim.dispose() }
})

test('assisted crane can demolish the whole of the Àgora', () => {
  const sim = new Simulation(agoraSite)
  try {
    demolish(sim, 60 * 1200)
    assert.equal(sim.structure.progress, 100)
    assert.ok(sim.contacts > 0)
  } finally { sim.dispose() }
})

test('excavator reaches the southern bow and breaks it', () => {
  const sim = new Simulation(agoraSite)
  try {
    sim.selectExcavator(true)
    const e = sim.excavator
    for (let i = 0; i < 6000 && !sim.structure.detached; i++) {
      const near = e.x < 7
      if (near && Math.abs(e.speed ?? 0) < 0.05 && !e.timer) e.scoop()
      const error = Math.atan2(-e.z, 20) - e.heading
      sim.step(undefined, { ...neutral, throttle: near ? 0 : 0.7, steer: near ? 0 : Math.max(-1, Math.min(1, error * 2)) })
    }
    assert.ok(e.strikes > 0 && sim.structure.detached > 0, `x ${e.x} z ${e.z} strikes ${e.strikes}`)
  } finally { sim.dispose() }
})
