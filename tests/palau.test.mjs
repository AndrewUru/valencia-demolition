import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { complexFrom } from '../src/geo/complex.ts'
import { toComplex } from '../src/mission/frame.ts'
import { generatePalau, PALAU, palauFrame, palauSite, shellPoint } from '../src/mission/palau.ts'
import { neutral } from '../src/physics/excavator.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached } from '../src/physics/structure.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()

test('Palau keeps its published size and lies on its mapped outline, clear of Montolivet', () => {
  const map = complexFrom(readFileSync(new URL('../src/geo/arts.json', import.meta.url), 'utf8'))
  const range = (kind, k) => {
    const v = map.shapes.find((s) => s.kind === kind).ring.map((p) => p[k])
    return [Math.min(...v), Math.max(...v)]
  }
  const parts = generatePalau(), all = bounds(parts)
  assert.ok(parts.length <= 215)
  assert.ok(Math.abs(all.y[1] - PALAU.height) < 0.5, `${all.y}`)
  assert.ok(Math.abs(2 * shellPoint(0, 0, 1)[2] - PALAU.width) < 0.1)
  const [east] = toComplex(palauFrame, all.x[0], 0), [west] = toComplex(palauFrame, all.x[1], 0)
  assert.ok(east > range('palau', 0)[1] - 6 && east < range('montolivet', 0)[1])
  assert.ok(west < range('palau', 0)[0] - 25)
  // Shell tips are high above the ground, where the traced outline is less accurate.
  const mid = toComplex(palauFrame, 0, 0)[0] + 120
  for (const e of [-1, 1]) {
    const tip = mid + e * PALAU.tip
    assert.ok(Math.abs(tip - range('palau', 0)[e < 0 ? 0 : 1]) < 6)
  }
})

test('Palau stands with sound solids; felling the tower drops the flying half of the feather', () => {
  const sim = new Simulation(palauSite)
  try {
    const parts = sim.structure.parts
    for (const p of parts) {
      assert.ok(volume(p.solid) > 0, `part ${p.id} (${p.kind}) is inside out`)
      assert.ok(p.supports.every((id) => id >= 0 && id < p.id) && p.needed <= p.supports.length)
      assert.equal(sim.bodies[p.id].collider(0).shape.type, R.ShapeType.ConvexPolyhedron)
    }
    for (let i = 0; i < 160; i++) sim.step()
    assert.equal(sim.structure.progress, 0)
    const crest = parts.filter((p) => p.pos.y > 25 && Math.abs(p.pos.z) < 1 && p.material === 'steel')
    const flying = crest.filter((p) => p.pos.x < -125), landed = crest.filter((p) => p.pos.x > -50)
    assert.ok(flying.length >= 5)
    for (const p of parts.slice(0, 4)) p.state = 'loose'
    sim.structure.propagate()
    for (let i = 0; i < 200; i++) sim.step()
    assert.ok(flying.every((p) => !attached(p)))
    assert.ok(landed.every(attached))
  } finally { sim.dispose() }
})

test('assisted crane can demolish the whole of the Palau', () => {
  const sim = new Simulation(palauSite)
  try {
    demolish(sim, 60 * 1200)
    assert.equal(sim.structure.progress, 100)
    assert.ok(sim.contacts > 0)
  } finally { sim.dispose() }
})

test('excavator reaches the plaza landing of the feather and breaks it', () => {
  const sim = new Simulation(palauSite)
  try {
    sim.selectExcavator(true)
    const e = sim.excavator
    for (let i = 0; i < 6000 && !sim.structure.detached; i++) {
      const close = e.x < 14 && Math.abs(e.speed ?? 0) < 0.05
      const error = Math.atan2(-e.z, 20) - e.heading
      if (close && !e.timer) e.scoop()
      sim.step(undefined, { ...neutral, throttle: e.x < 11 ? 0 : 0.7, steer: e.x < 11 ? 0 : Math.max(-1, Math.min(1, error * 2)) })
    }
    assert.ok(e.strikes > 0 && sim.structure.detached > 0, `x ${e.x} z ${e.z}`)
  } finally { sim.dispose() }
})
