import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Career } from '../src/story/career.ts'
import { MISSIONS } from '../src/story/script.ts'
import { city } from './support/story.mjs'
import { net, town } from './support/traffic.mjs'

await R.init()
const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
globalThis.document = { createElement: () => ({ getContext: () => pen }) }
const { CastView } = await import('../src/view/cast.ts')
const clear = (x, z) => town.height(x, z) === 0 && ![...net.around(x, z, 3)].some((l) => l.path.near(x, z).d < 2.1)
const stage = (career) => new CastView(career, {
  net, at: city.at, free: (x, z) => clear(x, z) && !town.push(x, z, 0.5),
  wall: (x, z, dx, dz) => town.ray({ x, y: 3.4, z }, { x: dx, y: 0, z: dz }, 22),
})
const save = (done, owned = []) => ({ version: 1, money: 0, done, owned, trips: 0 })

test('somebody waits at the start of every mission, except for the first one', () => {
  MISSIONS.forEach((m, i) => {
    const c = new Career(city, save(i))
    assert.equal(c.meeting, m.from)
    if (m.auto) assert.equal(c.host, undefined)
    else assert.ok(c.host && m.intro.some(([who]) => who === c.host), m.id)
  })
  assert.equal(new Career(city, save(MISSIONS.length)).host, undefined)
  assert.equal(new Career(city, save(8)).host, 'vidal', 'the one who receives in that place')
})
test('whoever waits stands on the pavement, near the meeting point and only there', () => {
  for (let i = 1; i < MISSIONS.length; i++) {
    const c = new Career(city, save(i, ['car'])), view = stage(c), [x, z] = city.at(MISSIONS[i].from)
    view.update(x, z, 0.1)
    const here = view.group.children.filter((o) => o.visible && o.name)
    assert.ok(here.length > 0, MISSIONS[i].id)
    for (const p of here) {
      const { x: u, z: v } = p.position
      assert.ok(clear(u, v) && Math.hypot(u - x, v - z) < 14, `${MISSIONS[i].id} ${p.name}`)
    }
    view.update(x + 900, z, 0.1)
    assert.ok(!view.group.children.some((o) => o.visible && o.name && Math.hypot(o.position.x - x, o.position.z - z) < 14))
  }
})
test('signs are all in place, off the carriageway, and change hands with the businesses', () => {
  const names = (owned, id) => {
    const view = stage(new Career(city, save(10, owned))), [x, z] = city.at(id)
    assert.equal(view.boards, 5)
    view.update(x, z, 0.1)
    const shown = view.group.children.filter((o) => o.visible && !o.name)
    for (const s of shown) assert.ok(![...net.around(s.position.x, s.position.z, 3)].some((l) => l.path.near(s.position.x, s.position.z).d < 1.7))
    return shown.length
  }
  assert.equal(names([], 'nau'), 0)
  assert.equal(names(['depot'], 'nau'), 1)
  assert.equal(names([], 'torre'), 1)
  assert.equal(names(['tower'], 'torre'), 1)
})
