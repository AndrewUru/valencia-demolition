import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { CAR_START } from '../src/mission/spots.ts'
import { idle } from '../src/physics/arsenal.ts'
import { isTurn } from '../src/traffic/network.ts'
import { Traffic, touch } from '../src/traffic/traffic.ts'
import { close, drive, net, overlap, town, wrap } from './support/traffic.mjs'

await R.init()
const HERE = { x: CAR_START[0], z: CAR_START[1] }
/** Machine standing still, as the traffic sees it. */
const still = (x, z, radius = 2) => ({ x, z, vx: 0, vz: 0, radius, heavy: true, circles: [[x, z]] })
for (const amount of [8, 40])
  test(`${amount} cars drive for five minutes without touching, jumping or getting stuck`, () => {
    const traffic = new Traffic(net, amount, undefined, 11), before = new Map()
    traffic.fill(HERE.x, HERE.z)
    assert.equal(traffic.cars.length, amount)
    let speed = 0, n = 0, crossed = 0
    for (let i = 0; i < 60 * 300; i++) {
      traffic.step(undefined, HERE)
      for (const c of traffic.cars) {
        const was = before.get(c.id)
        if (was) assert.ok(Math.hypot(c.x - was.x, c.z - was.z) < 0.4)
        if (was && was.on !== c.route[0] && isTurn(c.route[0])) crossed++
        before.set(c.id, { x: c.x, z: c.z, on: c.route[0] })
      }
      if (i % 12) continue
      traffic.cars.forEach((c, k) => {
        speed += c.v; n++
        assert.ok(c.waiting < 42 && !c.wreck)
        for (const o of traffic.cars.slice(k + 1)) assert.ok(!overlap(c, o), `${i / 60} s: ${c.x | 0}, ${c.z | 0}`)
      })
    }
    assert.ok(crossed > amount * 5, String(crossed))
    assert.ok((speed / n) * 3.6 > 14, String((speed / n) * 3.6))
  })

for (const id of ['ajuntament', 'mestalla', 'nou-mestalla', 'montolivet'])
  test(`traffic flows around ${id}`, () => {
    const [x, z] = PLACEMENTS.find((p) => p.id === id).origin, traffic = new Traffic(net, 20, undefined, 5)
    traffic.fill(x, z)
    assert.equal(traffic.cars.length, 20)
    let speed = 0, n = 0
    for (let i = 0; i < 60 * 120; i++) {
      traffic.step(undefined, { x, z })
      if (i % 12) continue
      traffic.cars.forEach((c, k) => {
        speed += c.v; n++
        assert.ok(c.waiting < 42)
        for (const o of traffic.cars.slice(k + 1)) assert.ok(!overlap(c, o), `${i / 60} s: ${c.x | 0}, ${c.z | 0}`)
      })
    }
    assert.ok((speed / n) * 3.6 > 12, String((speed / n) * 3.6))
  })

test('cars stop behind a machine, sound the horn and go round it if there is another lane', () => {
  const lane = net.lanes.find((l) => l.link.name === 'Carrer del Guadalaviar' && l.path.length > 80 && l.beside.length === 2)
  const traffic = new Traffic(net, 1), at = lane.path.at(60)
  const add = (l) => {
    traffic.amount = 1
    while (!traffic.cars.length) traffic.fill(at.x, at.z)
    const c = traffic.cars[0]
    c.route = [l]; c.s = 8; c.v = 10; c.last = undefined
    return c
  }
  const c = add(lane), body = still(at.x, at.z)
  let slowest = 99, past = false
  for (let i = 0; i < 60 * 20; i++) {
    traffic.step(body)
    slowest = Math.min(slowest, c.v)
    assert.ok(!touch(c, at.x, at.z, 1.8), 'never runs into it')
    past ||= Math.hypot(c.x - at.x, c.z - at.z) > 25 && c.route[0] !== lane
  }
  assert.ok(slowest < 0.5)
  assert.ok(past, 'gets past')

  const narrow = net.lanes.find((l) => !l.beside.length && l.path.length > 70), wall = narrow.path.at(50)
  const stuck = new Traffic(net, 1)
  while (!stuck.cars.length) stuck.fill(wall.x, wall.z)
  Object.assign(stuck.cars[0], { route: [narrow], s: 8, v: 8, last: undefined })
  const first = stuck.cars[0]
  let horns = 0
  // While the player is looking it queues; once out of sight it is taken away.
  for (let i = 0; i < 60 * 25; i++) { stuck.step(still(wall.x, wall.z), undefined, () => true); horns += stuck.events.splice(0).filter((e) => e.kind === 'horn').length }
  assert.ok(stuck.cars.includes(first) && first.v < 0.2 && horns > 0)
  for (let i = 0; i < 60; i++) stuck.step(still(wall.x, wall.z))
  assert.ok(!stuck.cars.includes(first))
})

test('cars never appear or vanish in sight', () => {
  const traffic = new Traffic(net, 12, undefined, 3), seen = (x) => x > HERE.x
  let ids = new Map()
  for (let i = 0; i < 60 * 90; i++) {
    traffic.step(undefined, HERE, seen)
    const now = new Map(traffic.cars.map((c) => [c.id, c.x]))
    for (const c of traffic.cars) if (!ids.has(c.id)) assert.ok(c.x < HERE.x + 0.5)
    for (const [id, x] of ids) if (!now.has(id)) assert.ok(x < HERE.x + 0.5 || x > HERE.x + 200, 'only far away')
    ids = now
  }
  assert.ok(traffic.cars.length > 6)
})

test('the car starts, brakes, reverses and turns, and stops against a building', () => {
  const world = drive(0)
  try {
    const a = world.sim.arsenal, run = (s, input) => { for (let i = 0; i < 60 * s; i++) { world.sim.step(undefined, undefined, { ...idle, ...input }); world.roam() } }
    run(4, { throttle: 1 })
    assert.ok(a.speed > 15 && a.speed < 25, String(a.speed))
    const from = { ...world.driver }
    run(4, { throttle: -1 })
    assert.ok(a.speed < -2 && a.speed >= -7)
    assert.ok(Math.hypot(world.driver.x - from.x, world.driver.z - from.z) < 40)
    run(1, {}); run(2, { fire: true })
    assert.equal(a.speed, 0)
    const h = a.heading
    run(1, { steer: 1 })
    assert.equal(a.heading, h, 'does not turn on the spot')
    run(1.5, { throttle: 1, steer: 1 })
    assert.ok(wrap(a.heading - h) > 0.2, 'A turns to the left')
    let bump = 0
    for (let i = 0; i < 60 * 25; i++) { world.sim.step(undefined, undefined, { ...idle, throttle: 1, steer: Math.sin(i / 90) }); bump = Math.max(bump, a.bump); assert.ok(!town.push(world.driver.x, world.driver.z, 0.5)) }
    assert.ok(bump > 2.5)
    assert.equal(world.sim.structure.detached, 0)
  } finally { close(world) }
})

test('a crash moves both cars and leaves the other one as an obstacle; a tank sweeps it away', () => {
  for (const heavy of [false, true]) {
    const world = drive(1)
    try {
      const { traffic } = world, a = world.sim.arsenal, d = world.driver, fx = -Math.cos(d.heading), fz = Math.sin(d.heading)
      if (heavy) world.swap('tank')
      while (!traffic.cars.length) traffic.fill(d.x, d.z)
      // Parked across the way of the player.
      const c = traffic.cars[0]
      traffic.blast(c.x, c.z, 1, 0)
      Object.assign(c, { x: d.x + fx * 25, z: d.z + fz * 25, heading: d.heading + 0.4 })
      Object.assign(c.wreck, { vx: 0, vz: 0, spin: 0 })
      const from = { x: c.x, z: c.z }
      a.speed = 16
      let crashes = 0, last = 0
      for (let i = 0; i < 150; i++) {
        world.sim.step(undefined, undefined, { ...idle, throttle: 1 })
        world.flow(() => true)
        crashes += traffic.events.splice(0).filter((e) => e.kind === 'crash').length
        if (i === 80) last = Math.hypot(world.driver.x - d.x, world.driver.z - d.z)
      }
      assert.ok(crashes > 0 && Math.hypot(c.x - from.x, c.z - from.z) > 1)
      assert.ok(last > 15)
      assert.ok(heavy ? a.speed > 10 : a.speed < 19, String(a.speed))
      for (const [x, z] of world.body.circles) assert.ok(!touch(c, x, z, world.body.radius - 0.25))
    } finally { close(world) }
  }
})

test('explosions throw the cars nearby', () => {
  const traffic = new Traffic(net, 6)
  traffic.fill(HERE.x, HERE.z)
  const c = traffic.cars[0], x = c.x
  traffic.blast(c.x - 2, c.z, 6, 3)
  for (let i = 0; i < 120; i++) traffic.step(undefined, HERE)
  assert.ok(c.wreck && c.x > x + 1)
})
