import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { roadsFrom } from '../src/geo/roads.ts'
import { toLocal } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { CAR_START, SPOTS } from '../src/mission/spots.ts'
import { World } from '../src/mission/world.ts'
import { idle } from '../src/physics/arsenal.ts'
import { Town } from '../src/physics/town.ts'
import { Network, Path, isTurn } from '../src/traffic/network.ts'
import { Traffic, touch } from '../src/traffic/traffic.ts'
import { blocks, city } from './support/city.mjs'

await R.init()
const source = readFileSync(new URL('../src/geo/roads.json', import.meta.url), 'utf8')
const net = new Network(roadsFrom(source)), town = new Town({ blocks, bounds: city.bounds })
const serrans = PLACEMENTS.find((p) => p.id === 'serrans')
const HERE = { x: CAR_START[0], z: CAR_START[1] }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const corners = (c) => [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].map(([a, b]) => {
  const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), u = (a * c.length) / 2, v = b * c.half
  return [c.x + fx * u - fz * v, c.z + fz * u + fx * v]
})
const overlap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 6 && (corners(b).some(([x, z]) => touch(a, x, z, 0.02)) || corners(a).some(([x, z]) => touch(b, x, z, 0.02)))
/** Machine standing still, as the traffic sees it. */
const still = (x, z, radius = 2) => ({ x, z, vx: 0, vz: 0, radius, heavy: true, circles: [[x, z]] })
/** World with a single landmark, so that each test starts quickly, and the car on its starting lane. */
function drive(amount, seed) {
  const world = new World(town, 0, [serrans])
  world.traffic = new Traffic(net, amount, (x, z, r) => town.push(x, z, r), seed)
  world.sim.select('car')
  const { link, s } = net.nearest(...CAR_START), p = net.of[link].at(-1).path.at(s)
  world.sim.place(...toLocal(serrans, p.x, p.z), Math.atan2(p.dz, -p.dx) - serrans.yaw)
  return world
}
const close = (world) => world.sims.forEach((s) => s.dispose())

test('the network is attributed, has no dead ends and keeps clear of buildings', () => {
  assert.match(source, /OpenStreetMap/)
  assert.match(source, /odbl/)
  assert.ok(net.links.length > 250)
  for (const l of net.lanes) assert.ok(l.out.length, l.link.name)
  const reach = (next) => { const seen = new Set([0]); for (const i of seen) for (const j of next(i)) seen.add(j); return seen.size }
  assert.equal(reach((i) => net.links[i].next), net.links.length)
  assert.equal(reach((i) => net.links.filter((l) => l.next.includes(i)).map((l) => l.id)), net.links.length)
  const blocked = [...net.lanes, ...net.turns].filter((t) => { for (let s = 0; s < t.path.length; s++) { const p = t.path.at(s); if (town.push(p.x, p.z, 0.85)) return true } })
  assert.deepEqual(blocked.map((t) => (t.link ?? t.from.link).name), [])
})

test('traffic keeps to the right in two-way streets', () => {
  const two = net.lanes.filter((l) => l.link.both && l.link.lanes > 1)
  assert.ok(two.length > 10)
  for (const l of two) {
    const s = l.path.length / 2, p = l.path.at(s), m = new Path(l.link.line).near(p.x, p.z), q = new Path(l.link.line).at(m.s)
    assert.ok((p.x - q.x) * -q.dz + (p.z - q.z) * q.dx > 1, l.link.name)
  }
})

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

for (const seed of [7, 21, 58])
  test(`with the keys alone, the car follows the route to the riverbed through traffic (${seed})`, () => {
    const world = drive(8, seed)
    try {
      const [gx, gz] = SPOTS[0].at, goal = net.nearest(gx, gz), here = world.driver
      const way = net.route(net.nearest(here.x, here.z, here.heading), goal), path = new Path(way.points)
      assert.ok(way.length > 1200 && way.length < 2200)
      world.traffic.fill(here.x, here.z)
      let time = 0, near = 0, met = 0, before = here, back = 0
      while (Math.hypot(world.driver.x - gx, world.driver.z - gz) > 14 && time < 420) {
        const d = world.driver, a = world.sim.arsenal
        near = path.near(d.x, d.z).s
        const aim = path.at(Math.min(path.length, near + 7 + a.speed * 0.6)), e = wrap(Math.atan2(aim.z - d.z, d.x - aim.x) - d.heading)
        // Give way to whoever is right in front, as a person would.
        const fx = -Math.cos(d.heading), fz = Math.sin(d.heading)
        const ahead = world.traffic.cars.some((c) => { const u = (c.x - d.x) * fx + (c.z - d.z) * fz, v = Math.abs((c.x - d.x) * -fz + (c.z - d.z) * fx); return u > 0 && u < 8 + a.speed * 1.3 && v < 2.1 })
        met += Number(world.traffic.cars.some((c) => Math.hypot(c.x - d.x, c.z - d.z) < 40))
        const limit = Math.min(12.5, ...path.slow.filter((q) => q.s > near && q.s < near + 30).map((q) => Math.max(4, q.v)))
        const throttle = ahead ? (a.speed > 0.3 ? -1 : 0) : Math.sign(limit - a.speed)
        world.sim.step(undefined, undefined, { ...idle, throttle, steer: Math.abs(e) < 0.02 ? 0 : Math.sign(e) })
        world.flow()
        world.sim.drain()
        assert.ok(Math.hypot(world.driver.x - before.x, world.driver.z - before.z) < 1, 'no jumps')
        before = world.driver
        back = a.speed < 0.2 ? back + 1 / 60 : 0
        assert.ok(back < 45, `stuck at ${d.x | 0}, ${d.z | 0}`)
        time += 1 / 60
      }
      assert.ok(time < 420, `arrives: ${near | 0} of ${path.length | 0} m`)
      assert.ok(met > 0, 'there was traffic on the way')
      assert.equal(world.traffic.cars.filter((c) => c.wreck).length, 0)
    } finally { close(world) }
  })
