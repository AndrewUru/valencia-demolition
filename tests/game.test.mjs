import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { GAME } from '../src/config.ts'
import { Structure, attached } from '../src/physics/structure.ts'
import { Simulation } from '../src/physics/simulation.ts'

await R.init()

function simulate(run) {
  const s = new Simulation()
  try {
    run(s)
  } finally {
    s.dispose()
  }
}

test('four storeys, an acyclic graph and supports for every non-root element', () => {
  const model = new Structure()
  const slabs = model.parts.filter((p) => p.kind === 'floor')
  assert.equal(new Set(slabs.map((p) => p.level)).size, 4)
  assert.equal(slabs.length, GAME.floors * GAME.bays * GAME.depth)
  for (const p of model.parts) {
    assert.ok(p.supports.every((id) => id >= 0 && id < p.id))
    assert.ok(p.needed <= p.supports.length)
    if (!p.needed) assert.ok(p.level === 0 && p.kind === 'column')
  }
  model.propagate()
  assert.ok(model.parts.every(attached))
})

test('localized damage cannot detach a piece twice', () => {
  const structure = new Structure()
  const window = structure.parts.find((p) => p.kind === 'window')
  structure.impact(window.id, window.pos, 1.3)
  const ids = new Set()
  const drop = (p) => {
    assert.ok(!ids.has(p.id))
    ids.add(p.id)
  }
  for (let i = 0; i < 200; i++) structure.tick(GAME.step, drop)
  assert.equal(window.state, 'falling')
  assert.ok(ids.size > 0 && ids.size < structure.parts.length)
  structure.impact(window.id, window.pos, 1.3)
  structure.tick(3, drop)
  assert.equal(ids.size, structure.detached)
})

test('loss of supports cascades over successive simulation ticks', () => {
  const s = new Structure()
  for (const p of s.parts) if (!p.needed) p.state = 'loose'
  s.propagate()
  s.tick(GAME.step, () => {})
  assert.ok(s.progress > 0 && s.progress < 100)
  for (let i = 0; i < 200; i++) s.tick(GAME.step, () => {})
  assert.equal(s.progress, 100)
})

test('no spontaneous collapse at rest and one joint after raising and lowering', () =>
  simulate((s) => {
    for (let i = 0; i < 160; i++) s.step()
    assert.equal(s.structure.detached, 0)
    assert.ok(Math.abs(s.crane.ball.translation().y - (GAME.top - GAME.startCable)) < 0.08)
    for (const sign of [1, -1]) {
      for (let i = 0; i < 200; i++) s.step({ turn: sign, lift: sign, pull: false })
      assert.equal(s.crane.length, sign === 1 ? GAME.minCable : GAME.maxCable)
      assert.equal(s.world.impulseJoints.len(), 1)
    }
  }))

test('first stroke produces a physical hit, shards and rubble while leaving part of the frame standing', () =>
  simulate((s) => {
    assert.ok(s.crane.swing())
    assert.equal(s.crane.swing(), false)
    for (let i = 0; i < 116; i++) s.step()
    const events = s.drain()
    assert.ok(events.some((e) => e.hit))
    assert.ok(events.some((e) => e.material === 'glass'))
    assert.ok(s.chips.length > 0)
    assert.ok(s.structure.progress > 0 && s.structure.progress < 100)
  }))

test('an entire run is playable via rotation, hoist and strikes', () =>
  simulate((s) => {
    let last = 0
    for (let i = 0; i < 1500 && last < 100; i++) {
      if (i % 118 === 0) s.crane.swing()
      const turn = i >= 365 && i < 410 ? 1 : i >= 690 && i < 780 ? -1 : i >= 959 && i < 1050 ? 1 : 0
      s.step({ turn, lift: i >= 120 && i < 231 ? -1 : 0, pull: false })
      s.drain()
      assert.ok(s.chips.length <= GAME.maxChips)
      assert.ok(s.structure.progress >= last)
      last = s.structure.progress
      assert.ok(Number.isFinite(s.crane.ball.translation().x))
    }
    assert.equal(last, 100)
  }))

test('guided aiming stops on manual input and never fires by itself', () =>
  simulate((s) => {
    s.aim()
    assert.ok(s.crane.aiming)
    s.step({ turn: 1, lift: 0, pull: false })
    assert.ok(!s.crane.aiming)
    s.aim()
    for (let i = 0; i < 200; i++) s.step()
    assert.ok(!s.crane.aiming)
    assert.equal(s.crane.strikes, 0)
    assert.equal(s.structure.progress, 0)
    assert.equal(s.world.impulseJoints.len(), 1)
  }))

test('the optional aim control can finish the job after a miss and recover the ball', () =>
  simulate((s) => {
    let prev = -1
    for (let i = 0; i < 2400 && s.structure.progress < 100; i++) {
      if (!s.crane.timer && !s.crane.aiming) {
        if (s.structure.progress === prev) {
          s.aim()
          prev = -1
        } else {
          prev = s.structure.progress
          s.crane.swing()
        }
      }
      s.step()
      s.drain()
    }
    assert.equal(s.structure.progress, 100)
    for (let i = 0; i < 240; i++) s.step()
    assert.ok(s.crane.ball.translation().y > 7)
  }))

test('fresh simulations restore identical budgets and dispose their arrays', () => {
  let initial
  for (let n = 0; n < 12; n++) {
    const s = new Simulation()
    const counts = [s.world.bodies.len(), s.world.colliders.len(), s.world.impulseJoints.len()]
    initial ??= counts
    assert.deepEqual(counts, initial)
    assert.equal(s.structure.progress, 0)
    s.crane.swing()
    for (let i = 0; i < 74; i++) s.step()
    s.dispose()
    assert.equal(s.bodies.length + s.chips.length + s.bursts.length, 0)
  }
})
