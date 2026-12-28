import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { BLOCK } from './support/block.mjs'
import { Simulation } from '../src/physics/simulation.ts'
import { CRANE_DRIVE } from '../src/physics/crane.ts'
import { Orbit } from '../src/view/orbit.ts'

await R.init()
globalThis.matchMedia = () => ({ matches: true })
const ctx = new Proxy({}, { get: (_, k) => k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {} })
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
const { Machine } = await import('../src/view/machine.ts')
const empty = { ...BLOCK, generate: () => [] }
function using(site, run) {
  const sim = new Simulation(site)
  const step = (n, input = {}) => {
    for (let i = 0; i < n; i++) sim.step({ turn: 0, lift: 0, pull: false, ...input })
  }
  try { run(sim, sim.crane, step) } finally { sim.dispose() }
}
const wall = (x, z, size = { x: 1, y: 3, z: 8 }) => ({
  id: 0, kind: 'column', material: 'concrete', pos: { x, y: size.y / 2, z }, size,
  face: 0, level: 0, supports: [], needed: 0, hp: 1, state: 'intact', delay: 0,
})

test('crane drives forward, reverses and brakes; idle input never advances it', () => using(empty, (s, c, step) => {
  step(120)
  assert.equal(c.x, BLOCK.rig.machineX)
  step(120, { throttle: 1 })
  assert.ok(c.x < BLOCK.rig.machineX - 3)
  assert.equal(c.speed, CRANE_DRIVE.forward)
  step(60)
  assert.equal(c.speed, 0)
  const stopped = c.x
  step(120)
  assert.equal(c.x, stopped)
  step(180, { throttle: -1 })
  assert.ok(c.x > stopped + 4)
  assert.equal(c.speed, -CRANE_DRIVE.reverse)
}))

test('track steering changes travel direction independently of the 360 degree turret', () => using(empty, (s, c, step) => {
  step(165, { steer: 1 })
  step(30)
  assert.ok(c.heading > 1.5 && c.heading < 1.8)
  assert.equal(c.angle, 0)
  assert.equal(c.x, BLOCK.rig.machineX)
  assert.ok(c.leftTrack < 0 && c.rightTrack > 0)
  step(140, { throttle: 1 })
  step(60)
  assert.ok(c.z > 4)
  assert.ok(Math.abs(c.x - BLOCK.rig.machineX) < 1)
  const pose = [c.x, c.z, c.heading]
  step(660, { turn: 1 })
  assert.deepEqual([c.x, c.z, c.heading], pose)
  assert.ok(Math.abs(c.angle) < 0.5, 'turret completes a full revolution')
  const view = new Machine(new Scene(), BLOCK.rig)
  view.sync(c)
  assert.equal(view.base.rotation.y, c.heading)
  assert.equal(view.cab.rotation.y, c.yaw)
}))

test('the crane drives away freely, faster in high gear, but cannot cross a standing wall', () => {
  using(empty, (s, c, step) => {
    step(1200, { throttle: -1 })
    assert.ok(!c.blocked)
    const far = c.x
    assert.ok(far > BLOCK.rig.machineX + 25)
    step(120, { throttle: 1 })
    step(600, { throttle: 1, boost: true })
    assert.ok(c.speed > CRANE_DRIVE.forward * 4)
    assert.ok(Math.hypot(c.ball.translation().x - c.tip.x, c.ball.translation().z - c.tip.z) < 6, 'the ball keeps up')
  })
  using({ ...empty, generate: () => [wall(0, 0)] }, (s, c, step) => {
    step(600, { throttle: 1 })
    assert.ok(c.blocked)
    assert.ok(c.x >= 4 && c.x < 4.2)
    assert.equal(s.structure.detached, 0)
    step(120, { throttle: -1 })
    assert.ok(c.x > 6 && !c.blocked)
  })
})

test('manual driving cancels guidance and a blocked guide does not teleport through a wall', () => {
  using(BLOCK, (s, c, step) => {
    s.aim()
    assert.ok(c.aiming)
    step(1, { throttle: -1 })
    assert.equal(c.aiming, false)
    assert.equal(c.strikes, 0)
    s.aim()
    step(1, { steer: 1 })
    assert.equal(c.aiming, false)
  })
  using({ ...empty, generate: () => [wall(7, 0)] }, (s, c) => {
    s.step() // populate Rapier's spatial query pipeline
    c.aimAt(5, 0)
    for (let i = 0; i < 200 && c.aiming; i++) {
      c.step({ turn: 0, lift: 0, pull: false }, () => -12)
      s.world.step()
    }
    assert.ok(c.blocked && !c.aiming)
    assert.ok(c.x > 11)
  })
})

test('switching tools preserves the driven pose and ball position; reconstruction resets them', () => {
  using(empty, (s, c, step) => {
    step(100, { throttle: -1, steer: 0.3, turn: -0.5 })
    const pose = [c.x, c.z, c.heading, c.angle, c.length]
    const ball = { ...c.ball.translation() }
    s.selectExcavator(true)
    step(120)
    s.selectExcavator(false)
    assert.deepEqual([c.x, c.z, c.heading, c.angle, c.length], pose)
    assert.deepEqual({ ...c.ball.translation() }, ball)
    assert.equal(c.speed, 0)
    assert.equal(c.angular, 0)
    assert.equal(s.world.impulseJoints.len(), 1)
  })
  using(empty, (s, c) => assert.deepEqual([c.x, c.z, c.heading, c.angle], [BLOCK.rig.machineX, 0, 0, 0]))
})

test('a sideways crane strike makes physical contact and demolishes its target', () => {
  using({ ...empty, generate: () => [wall(BLOCK.rig.machineX, 12, { x: 5, y: 12, z: 0.5 })] }, (s, c, step) => {
    step(155, { turn: 1 })
    step(120, { pull: true })
    assert.equal(s.structure.detached, 0)
    assert.ok(c.swing())
    step(120)
    assert.ok(c.attackDirection.z > 0.99)
    assert.equal(c.strikes, 1)
    assert.ok(s.drain().some(e => e.hit))
    assert.equal(s.structure.progress, 100)
  })
})

test('the camera follows crane travel in both axes and its boom direction', () => {
  const orbit = new Orbit(BLOCK.view)
  orbit.fit(1280, 720)
  orbit.follow({ x: BLOCK.rig.machineX, z: 0, yaw: 0 })
  orbit.update(10, 0)
  const initial = orbit.camera.position.clone()
  orbit.follow({ x: BLOCK.rig.machineX + 8, z: 5, yaw: 0 })
  orbit.update(10, 0)
  assert.ok(orbit.camera.position.distanceTo(initial.clone().add(new Vector3(8, 0, 5))) < 1e-6)
  orbit.follow({ x: BLOCK.rig.machineX + 8, z: 5, yaw: Math.PI / 2 })
  orbit.update(10, 0)
  assert.ok(orbit.camera.position.z > initial.z + 15)
})
