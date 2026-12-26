import test from 'node:test'
import assert from 'node:assert/strict'
import { ARTS_OBJECTIVES, ArtsMission } from '../src/mission/arts.ts'

test('the inventory includes the landmarks and bridges, with unique identifiers', () => {
  assert.equal(new Set(ARTS_OBJECTIVES.map((o) => o.id)).size, ARTS_OBJECTIVES.length)
  assert.ok(ARTS_OBJECTIVES.some((o) => o.id === 'assut' && o.kind === 'bridge'))
  assert.ok(ARTS_OBJECTIVES.some((o) => o.id === 'other-bridges' && o.kind === 'bridge'))
})

test('only original assigned pieces count, and missing models cannot complete the mission', () => {
  const mission = new ArtsMission({ hemisferic: [1, 2], assut: [3] })
  mission.detach(1)
  mission.detach(1)
  mission.detach(99)
  assert.deepEqual(mission.status('hemisferic'), { total: 2, demolished: 1, complete: false })
  mission.detach(2)
  mission.detach(3)
  assert.equal(mission.status('hemisferic').complete, true)
  assert.equal(mission.status('assut').complete, true)
  assert.equal(mission.complete, false)
  mission.reset()
  assert.equal(mission.status('hemisferic').demolished, 0)
  assert.equal(mission.status('assut').complete, false)
})

test('all objectives must be modelled and demolished, with no piece assigned twice', () => {
  assert.throws(() => new ArtsMission({ palau: [1], assut: [1] }), /duplicate/)
  assert.throws(() => new ArtsMission({ palau: [-1] }), /Invalid/)
  const models = Object.fromEntries(ARTS_OBJECTIVES.map((o, i) => [o.id, [i]]))
  const mission = new ArtsMission(models)
  ARTS_OBJECTIVES.forEach((_, i) => mission.detach(i))
  assert.equal(mission.complete, true)
  mission.reset()
  assert.equal(mission.complete, false)
})
