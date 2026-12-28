import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { DIGGER } from '../src/config.ts'
import { neutral, localPoint } from '../src/physics/excavator.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { BLOCK } from './support/block.mjs'
import { Operator } from '../src/view/operator.ts'

await R.init()
globalThis.matchMedia = () => ({ matches: true })
function dig(run) {
  const s = new Simulation(BLOCK)
  try {
    s.selectExcavator(true)
    const advance = (n, input = {}) => {
      const ctrl = { ...neutral, ...input }
      for (let i = 0; i < n; i++) s.step(undefined, ctrl)
    }
    run(s, s.excavator, advance)
  } finally {
    s.dispose()
  }
}

test('driving accelerates, coasts to a stop and cannot cross an intact ground floor', () =>
  dig((s, e, advance) => {
    advance(15, { throttle: 1 })
    assert.ok(e.speed > 0 && e.speed < DIGGER.maxForward)
    const x = e.x
    advance(22)
    assert.ok(e.x < x && e.speed === 0)
    advance(205, { throttle: 1 })
    assert.ok(e.x > 1.8 && e.blocked)
    advance(460, { throttle: -1 })
    assert.ok(e.x > 14 && !e.blocked)
    const slow = -e.speed
    advance(120, { throttle: 1, boost: true })
    assert.ok(e.speed > slow * 2)
  }))
test('counter-rotating tracks and independent upper carriage, with reversible arm alignment', () =>
  dig((s, e, advance) => {
    advance(50, { steer: 1 })
    advance(18)
    assert.ok(e.heading > 0.5)
    assert.ok(e.leftTrack < 0 && e.rightTrack > 0)
    assert.equal(e.slew, 0)
    const h = e.heading
    advance(54, { slew: -1, boom: 1, elbow: -1, wrist: 1 })
    assert.equal(e.heading, h)
    assert.ok(e.slew < -0.8 && e.pose.tipY > 2)
    e.align()
    advance(160)
    assert.equal(e.slew, 0)
    assert.equal(e.aligning, false)
    assert.equal(e.heading, h)
    assert.equal(e.wrist, -0.38)
    assert.ok(e.scoop())
    advance(14)
    advance(1, { boom: 1 })
    assert.equal(e.timer, 0)
  }))
test('a moving scoop damages the facade on physical contact, an idle scoop causes no damage', () =>
  dig((s, e, advance) => {
    advance(65)
    assert.equal(s.structure.detached, 0)
    assert.equal(s.crane.swing(), false)
    assert.ok(e.scoop())
    assert.equal(e.scoop(), false)
    advance(7)
    assert.equal(s.contacts, 0)
    advance(120)
    assert.ok(s.drain().some((b) => b.hit))
    assert.ok(s.structure.progress > 0 && s.structure.progress < 100)
    assert.ok(e.strikes > 0)
    const n = s.structure.detached
    advance(60)
    assert.equal(s.structure.detached, n)
    assert.equal(e.timer, 0)
  }))
test('a free block is moved and lifted by bucket colliders, including in an empty lot', () =>
  dig((s, e, advance) => {
    // Face away from the structure. No impulses from a falling panel can move the test piece.
    advance(174, { slew: 1 })
    const at = localPoint(e.x, e.z, e.yaw, 5.55, 0.235, DIGGER.offset)
    const body = s.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z))
    s.world.createCollider(
      R.ColliderDesc.cuboid(0.22, 0.22, 0.22).setMass(8).setCollisionGroups(0xfffefffe),
      body,
    )
    advance(12)
    e.scoop()
    let rise = 0,
      shift = 0
    for (let i = 0; i < 130; i++) {
      advance(1)
      const p = body.translation()
      rise = Math.max(rise, p.y - at.y)
      shift = Math.max(shift, Math.hypot(p.x - at.x, p.z - at.z))
    }
    assert.equal(s.structure.detached, 0)
    assert.ok(shift > 0.45, 'shift ' + shift)
    assert.ok(rise > 0.1, 'rise ' + rise)
  }))
test('switches cancel pending inputs, maintain one world, preserve destruction and leave the crane playable', () =>
  dig((s, e, advance) => {
    e.scoop()
    advance(128)
    const world = s.world,
      snapshot = s.structure.detached,
      count = world.bodies.len()
    for (let i = 0; i < 25; i++) {
      s.selectExcavator(false)
      assert.equal(e.scoop(), false)
      assert.equal(e.bucket.isEnabled(), false)
      assert.equal(s.crane.ball.isEnabled(), true)
      assert.ok(s.crane.swing())
      advance(2)
      s.selectExcavator(true)
      assert.equal(s.crane.ball.isEnabled(), false)
      assert.equal(s.crane.timer, 0)
      advance(2)
      assert.equal(world.bodies.len(), count)
      assert.equal(world.impulseJoints.len(), 1)
    }
    assert.equal(s.world, world)
    assert.equal(s.structure.detached, snapshot)
    assert.equal(s.crane.strikes, 0)
    s.selectExcavator(false)
    s.crane.swing()
    advance(130)
    assert.equal(s.crane.strikes, 1)
    assert.ok(s.structure.detached > snapshot)
  }))
test('manual extremes keep all bucket edges clear of the ground, with finite kinematics', () =>
  dig((s, e, advance) => {
    for (let i = 0; i < 520; i++) {
      advance(1, {
        boom: i % 231 > 140 ? 1 : -1,
        elbow: i % 208 > 108 ? -1 : 1,
        wrist: i % 148 > 72 ? -1 : 1,
        slew: 1,
      })
      assert.ok(e.pose.min >= 0.099 && Number.isFinite(e.toolSpeed))
      const [u, v] = DIGGER.profile.at(-1)
      const lip = new T.Vector3(-u, v, 0)
        .applyQuaternion(new T.Quaternion().copy(e.bucket.rotation()))
        .add(e.bucket.translation())
      assert.ok(lip.distanceTo(e.tip) < 0.0001)
    }
  }))
test('cab and follow cameras track the tool at desktop and mobile aspect ratios', () =>
  dig((s, e, advance) => {
    const o = new Operator(BLOCK.view)
    o.select(true)
    for (const [w, h] of [
      [1440, 900],
      [844, 390],
      [390, 844],
      [360, 780],
    ]) {
      o.fit(w, h)
      for (const cab of [false, true]) {
        if (o.inside !== cab) o.changeCamera()
        o.update(1, 0, e)
        const cam = o.camera
        cam.updateMatrixWorld()
        const lip = new T.Vector3().copy(e.tip).project(cam)
        assert.ok(
          Math.max(Math.abs(lip.x), Math.abs(lip.y)) < 1 && lip.z < 1,
          JSON.stringify([w, h, cab, lip]),
        )
      }
    }
    const eye = o.camera.position.clone()
    advance(45, { slew: 1 })
    o.update(0.16, 0, e)
    assert.ok(eye.distanceTo(o.camera.position) > 0.3)
    o.select(false)
    assert.equal(o.inside, false)
  }))

test('visible teeth follow the physics rig and the tread imprint buffer stays bounded', async () => {
  const ctx = new Proxy(
    {},
    { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const { ExcavatorView } = await import('../src/view/excavator.ts')
  const { TrackMarks } = await import('../src/view/track-marks.ts')
  dig((sim, e, advance) => {
    const scene = new T.Scene(),
      view = new ExcavatorView(scene),
      marks = new TrackMarks(scene)
    e.scoop()
    for (let i = 0; i < 115; i++) {
      advance(1, { slew: 0.22, throttle: -0.36 })
      view.sync(e, false)
      marks.step(e)
      scene.updateMatrixWorld()
      const [u, v] = DIGGER.profile.at(-1)
      const lip = view.bucket.localToWorld(new T.Vector3(-u, v, 0))
      assert.ok(lip.distanceTo(e.tip) < 0.00001)
    }
    const before = scene.children.length
    for (let i = 0; i < 300; i++) {
      e.leftTrack += 0.32
      e.rightTrack += 0.32
      marks.step(e)
    }
    assert.equal(scene.children.length, before)
    assert.equal(marks.mesh.count, marks.mesh.instanceMatrix.count)
    marks.clear()
    assert.equal(marks.mesh.count, 0)
    sim.selectExcavator(false)
    view.sync(e, false)
    assert.equal(view.group.visible, false)
  })
})

test('one continuous job can start with the excavator and finish with the crane', () =>
  dig((sim, e, advance) => {
    e.scoop()
    advance(125)
    const start = sim.structure.progress
    assert.ok(start > 0 && start < 100)
    sim.selectExcavator(false)
    let prev = -1
    for (let i = 0; i < 6000 && sim.structure.progress < 100; i++) {
      if (!sim.crane.timer && !sim.crane.aiming) {
        if (sim.structure.progress === prev) {
          sim.aim()
          prev = -1
        } else {
          prev = sim.structure.progress
          sim.crane.swing()
        }
      }
      sim.step()
      sim.drain()
    }
    assert.equal(sim.structure.progress, 100)
    sim.selectExcavator(true)
    advance(15, { throttle: 1 })
    assert.equal(sim.structure.progress, 100)
    assert.ok(e.speed > 0)
  }))
