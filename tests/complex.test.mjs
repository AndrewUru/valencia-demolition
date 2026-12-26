import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { complexFrom } from '../src/geo/complex.ts'
import { contains } from '../src/geo/projection.ts'
import { ASSUT, pylonPoint } from '../src/mission/assut.ts'
import { ARTS_OBJECTIVES } from '../src/mission/arts.ts'
import { ASSUT_JOINTS, missionState, PLACEMENTS } from '../src/mission/complex.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'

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
