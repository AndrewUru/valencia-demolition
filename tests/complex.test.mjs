import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { complexFrom } from '../src/geo/complex.ts'
import { contains } from '../src/geo/projection.ts'
import { ASSUT, pylonPoint } from '../src/mission/assut.ts'
import { ARTS_OBJECTIVES } from '../src/mission/arts.ts'
import { ASSUT_JOINTS, missionState, PLACEMENTS } from '../src/mission/complex.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'
import R from '@dimforge/rapier3d-compat'
import { Simulation } from '../src/physics/simulation.ts'

const map = complexFrom(readFileSync(new URL('../src/geo/arts.json', import.meta.url), 'utf8'))
const ring = (kind) => map.shapes.find((s) => s.kind === kind).ring
const at = (id) => PLACEMENTS.find((p) => p.id === id)

test('the map is attributed and covers the landmarks around the Hemisfèric', () => {
  assert.match(map.source, /OpenStreetMap/)
  assert.match(map.license, /odbl/)
  for (const kind of ['palau', 'hemisferic', 'museu', 'umbracle', 'agora', 'assut', 'montolivet', 'water'])
    assert.ok(map.shapes.some((s) => s.kind === kind), kind)
  const xs = ring('hemisferic').map((p) => p[0])
  assert.ok(Math.abs(Math.max(...xs) + Math.min(...xs)) < 1)
})

test('modelled Hemisfèric lies on its mapped outline', () => {
  const xs = ring('hemisferic').map((p) => p[0])
  const [tip, end] = [0, -100].map((x) => toComplex(at('hemisferic'), x, 0))
  assert.ok(Math.abs(tip[0] - Math.max(...xs)) < 1.5)
  assert.ok(Math.abs(end[0] - Math.min(...xs)) < 1.5)
})

test('modelled bridge lies within its mapped deck, at the measured joints', () => {
  const [a, b] = ASSUT_JOINTS
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - (ASSUT.span + ASSUT.back)) < 1)
  const south = toComplex(at('assut'), -ASSUT.span - ASSUT.back, 0)
  assert.ok(Math.hypot(south[0] - b[0], south[1] - b[1]) < 1)
  for (const x of [-2, -60, -120, -178])
    for (const z of [-16, 0, 16]) assert.ok(contains(ring('assut'), toComplex(at('assut'), x, z)), `${x},${z}`)
  // The pylon rises on the southern bank and the backstays land inside the access deck.
  assert.ok(toComplex(at('assut'), pylonPoint(1)[0], 0)[1] > toComplex(at('assut'), -ASSUT.span, 0)[1])
  assert.ok(contains(ring('assut'), toComplex(at('assut'), -ASSUT.span - ASSUT.anchor, 0)))
})

test('mission progress adds every modelled objective but stays open while others are missing', () => {
  const parts = PLACEMENTS.map((p) => p.site.generate())
  assert.equal(missionState(parts).percent, 0)
  for (const p of parts[1]) p.state = 'rubble'
  const half = missionState(parts)
  assert.equal(half.status[1].complete, true)
  assert.equal(half.status[0].complete, false)
  assert.ok(half.percent > 0 && half.percent < 100)
  for (const p of parts.flat()) p.state = 'falling'
  const all = missionState(parts)
  assert.equal(all.percent, 100)
  assert.ok(PLACEMENTS.length < ARTS_OBJECTIVES.length)
  assert.equal(all.mission.complete, false)
})

test('six independent objectives include the Museu; rebuilding it preserves the other objectives', async () => {
  await R.init()
  assert.deepEqual(PLACEMENTS.map((p) => p.id), ['hemisferic', 'assut', 'montolivet', 'museu', 'palau', 'agora'])
  const sims = PLACEMENTS.map((p) => new Simulation(p.site))
  try {
    for (const i of [0, 3]) {
      const s = sims[i], p = s.structure.parts[0]
      s.structure.impact(p.id, p.pos, 3)
      for (let j = 0; j < 160; j++) s.step()
      assert.ok(s.structure.progress > 0)
    }
    const previous = sims[0].structure.progress
    sims[3].dispose()
    sims[3] = new Simulation(at('museu').site)
    assert.equal(sims[3].structure.progress, 0)
    assert.equal(sims[0].structure.progress, previous)
    const state = missionState(sims.map((s) => s.structure.parts))
    assert.equal(state.status[3].demolished, 0)
    assert.ok(state.status[0].demolished > 0)
  } finally { sims.forEach((s) => s.dispose()) }
})
