import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { SPOTS } from '../src/mission/spots.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { idle } from '../src/physics/arsenal.ts'
import { Path } from '../src/traffic/network.ts'
import { close, drive, net, wrap } from './support/traffic.mjs'

await R.init()
/** Follows the arrows with the keys alone, as a careful person would, and returns the metres of the way. */
function follow(world, spot, most) {
  const goal = net.nearest(...SPOTS.find((s) => s.id === spot).at, undefined, 260), here = world.driver
  const way = net.route(net.nearest(here.x, here.z, here.heading), goal), path = new Path(way.points), end = path.at(path.length)
  world.traffic.fill(here.x, here.z)
  let time = 0, near = 0, met = 0, before = here, back = 0
  const visited = new Set()
  while (Math.hypot(world.driver.x - end.x, world.driver.z - end.z) > 12 && time < most) {
    const d = world.driver, a = world.sim.arsenal
    visited.add(world.place.id)
    // Only the next stretch: the way may pass twice by the same place.
    near += new Path(path.cut(Math.max(0, near - 5), Math.min(path.length, near + 40))).near(d.x, d.z).s - Math.min(5, near)
    const aim = path.at(Math.min(path.length, near + 7 + a.speed * 0.6)), e = wrap(Math.atan2(aim.z - d.z, d.x - aim.x) - d.heading)
    const fx = -Math.cos(d.heading), fz = Math.sin(d.heading)
    const ahead = world.traffic.cars.some((c) => { const u = (c.x - d.x) * fx + (c.z - d.z) * fz, v = Math.abs((c.x - d.x) * -fz + (c.z - d.z) * fx); return u > 0 && u < 8 + a.speed * 1.3 && v < 2.1 })
    met += Number(world.traffic.cars.some((c) => Math.hypot(c.x - d.x, c.z - d.z) < 40))
    const limit = Math.min(12.5, ...path.slow.filter((q) => q.s > near && q.s < near + 30).map((q) => Math.max(4, q.v)))
    const throttle = ahead ? (a.speed > 0.3 ? -1 : 0) : Math.sign(limit - a.speed)
    world.sim.step(undefined, undefined, { ...idle, throttle, steer: Math.abs(e) < 0.02 ? 0 : Math.sign(e) })
    world.roam()
    world.flow()
    world.sim.drain()
    assert.ok(Math.hypot(world.driver.x - before.x, world.driver.z - before.z) < 1, 'no jumps')
    before = world.driver
    back = a.speed < 0.2 ? back + 1 / 60 : 0
    assert.ok(back < 45, `stuck at ${d.x | 0}, ${d.z | 0}`)
    time += 1 / 60
  }
  assert.ok(time < most, `arrives: ${near | 0} of ${path.length | 0} m`)
  assert.ok(met > 0, 'there was traffic on the way')
  assert.equal(world.traffic.cars.filter((c) => c.wreck).length, 0)
  return { length: way.length, visited }
}

for (const seed of [7, 21, 58])
  test(`with the keys alone, the car follows the route to the riverbed through traffic (${seed})`, () => {
    const world = drive(8, seed)
    try {
      const { length } = follow(world, 'cauce', 420)
      assert.ok(length > 1200 && length < 2200)
    } finally { close(world) }
  })

for (const seed of [7, 21])
  test(`with the keys alone, the car crosses the city from Serrans to the Ciutat de les Arts (${seed})`, () => {
    const world = drive(8, seed, PLACEMENTS)
    try {
      const { length, visited } = follow(world, 'arts', 1100)
      assert.ok(length > 4000 && length < 6000, String(length))
      assert.ok(visited.has('serrans') && visited.size > 2, [...visited].join())
    } finally { close(world) }
  })
