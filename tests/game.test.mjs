import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { GAME } from '../src/config.ts'
import { Structure, attached } from '../src/physics/structure.ts'
import { BLOCK, FRAME } from './support/block.mjs'
import { Simulation } from '../src/physics/simulation.ts'

await R.init()

function simulate(run) {
  const s = new Simulation(BLOCK)
  try {
    run(s)
  } finally {
    s.dispose()
  }
}

test('four storeys, an acyclic graph and supports for every non-root element', () => {
  const model = new Structure(BLOCK.generate(), BLOCK.shock)
  const slabs = model.parts.filter((p) => p.kind === 'floor')
  assert.equal(new Set(slabs.map((p) => p.level)).size, 4)
  assert.equal(slabs.length, FRAME.floors * FRAME.bays * FRAME.depth)
  for (const p of model.parts) {
    assert.ok(p.supports.every((id) => id >= 0 && id < p.id))
    assert.ok(p.needed <= p.supports.length)
    if (!p.needed) assert.ok(p.level === 0 && p.kind === 'column')
  }
  model.propagate()
  assert.ok(model.parts.every(attached))
})

test('localized damage cannot detach a piece twice', () => {
  const structure = new Structure(BLOCK.generate(), BLOCK.shock)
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
  const s = new Structure(BLOCK.generate(), BLOCK.shock)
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
    assert.ok(Math.abs(s.crane.ball.translation().y - (BLOCK.rig.top - BLOCK.rig.startCable)) < 0.08)
    for (const sign of [1, -1]) {
      for (let i = 0; i < 200; i++) s.step({ turn: sign, lift: sign, pull: false })
      assert.equal(s.crane.length, sign === 1 ? BLOCK.rig.minCable : BLOCK.rig.maxCable)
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

test('an entire run is playable with manual driving, turret, hoist and strikes', () =>
  simulate((s) => {
    let last = 0
    for (let i = 0; i < 6500 && last < 100; i++) {
      const target = s.structure.parts.filter(p => p.kind === 'floor' && attached(p))
        .sort((a, b) => b.pos.x - a.pos.x || a.level - b.level || Math.abs(a.pos.z) - Math.abs(b.pos.z))[0]
      // Bare columns are left for the aiming aid, which has its own test.
      if (!target) break
      const c = s.crane
      const front = Math.max(...s.structure.parts.filter(p => p.kind === 'floor' && attached(p)).map(p => p.pos.x + p.size.x / 2))
      const dx = c.x - target.pos.x - target.size.x / 2
      const angle = Math.atan2(target.pos.z, dx)
      const gap = Math.hypot(dx, target.pos.z) - c.rig.reach - c.rig.radius
      const length = Math.min(c.rig.maxCable, Math.hypot(c.rig.top - target.pos.y, gap) + 0.58)
      const xError = c.x - front - c.rig.machineX
      const turn = Math.abs(angle - c.angle) > 0.012 ? Math.sign(angle - c.angle) : 0
      const lift = Math.abs(c.length - length) > 0.08 ? Math.sign(c.length - length) : 0
      // Brake before the working position; use only the same inputs exposed on the keyboard.
      const throttle = c.timer ? 0 : xError > c.speed * c.speed / 8 + 0.12 ? 1 : 0
      if (!turn && !lift && !throttle && Math.abs(c.speed) < 0.02) c.swing()
      s.step({ throttle, turn, lift, pull: false })
      s.drain()
      assert.ok(s.chips.length <= GAME.maxChips)
      assert.ok(s.structure.progress >= last)
      last = s.structure.progress
      assert.ok(Number.isFinite(c.ball.translation().x))
    }
    for (let i = 0; i < 200; i++) s.step()
    last = s.structure.progress
    assert.ok(last >= 95, String(last))
    assert.ok(!s.structure.parts.some((p) => p.kind === 'floor' && attached(p)))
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
    for (let i = 0; i < 6000 && s.structure.progress < 100; i++) {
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
    const s = new Simulation(BLOCK)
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
