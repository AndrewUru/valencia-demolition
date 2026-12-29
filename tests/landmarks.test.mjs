import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { AJUNTAMENT } from '../src/mission/ajuntament.ts'

import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { NOU } from '../src/mission/nou-mestalla.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached, Structure } from '../src/physics/structure.ts'
import { bounds, demolish, volume } from './support/models.mjs'

await R.init()
const names = ['nord', 'bous', 'ajuntament', 'serrans', 'mestalla', 'nou-mestalla']
const at = (id) => PLACEMENTS.find((p) => p.id === id)

test('landmarks have their own place, name and address', () => {
  assert.equal(PLACEMENTS.length, 12)
  assert.equal(new Set(PLACEMENTS.map((p) => p.id)).size, 12)
  for (const p of PLACEMENTS) for (const q of PLACEMENTS)
    if (p !== q) assert.ok(Math.hypot(p.origin[0] - q.origin[0], p.origin[1] - q.origin[1]) > 20, p.id + q.id)
  // From the opera house to the new stadium there are about six kilometres.
  const [a, b] = [at('palau').origin, at('nou-mestalla').origin]
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 4500)
})

test('published measures: 88 m of town hall façade, 33 m gate towers and 50 columns of 38 m', () => {
  const hall = bounds(at('ajuntament').site.generate().filter((p) => p.pos.x > -15 && p.pos.y < 20))
  assert.ok(Math.abs(hall.z[1] - hall.z[0] - AJUNTAMENT.facade) < 1)
  assert.ok(Math.abs(bounds(at('serrans').site.generate()).y[1] - 33) < 0.7)
  const columns = at('nou-mestalla').site.generate().filter((p) => p.kind === 'column')
  assert.equal(columns.length, NOU.columns)
  for (const c of columns) assert.ok(Math.abs(c.pos.y + c.size.y / 2 - NOU.column) < 1)
})

for (const id of names) {
  test(`${id}: closed solids, supports that lead to the ground and a collapse that reaches every piece`, () => {
    const parts = at(id).site.generate()
    for (const p of parts) {
      assert.ok(volume(p.solid) > 0, `${id} ${p.id}`)
      for (const s of p.look.skins ?? []) assert.ok(volume(s.solid) > 0, `${id} ${p.id} skin`)
      assert.ok(p.pos.y - p.size.y / 2 > -0.05)
      assert.ok(p.supports.every((s) => s < p.id) && p.needed <= p.supports.length)
      if (!p.needed) assert.ok(p.pos.y - p.size.y / 2 < 1.5, 'whatever has no support stands on the ground')
    }
    const s = new Structure(parts, 8)
    for (const p of parts) if (!p.needed) p.state = 'loose'
    s.propagate()
    for (let i = 0; i < 900; i++) s.tick(1 / 60, () => {})
    assert.equal(s.progress, 100)
  })
  test(`${id}: stands still, and the aided crane reaches it and brings pieces down`, () => {
    const sim = new Simulation(at(id).site)
    try {
      for (let i = 0; i < 90; i++) sim.step()
      assert.equal(sim.structure.detached, 0)
      assert.ok(sim.structure.parts.every(attached))
      demolish(sim, 1500)
      assert.ok(sim.crane.strikes >= 1 && sim.structure.detached > 0)
    } finally { sim.dispose() }
  })
}

for (const id of ['ajuntament', 'serrans'])
  test(`${id}: can be cleared with the crane alone`, () => {
    const sim = new Simulation(at(id).site)
    try {
      demolish(sim, 60 * 420)
      assert.equal(sim.structure.progress, 100)
    } finally { sim.dispose() }
  })
