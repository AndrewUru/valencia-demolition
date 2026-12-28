import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { World } from '../src/mission/world.ts'
import { idle } from '../src/physics/arsenal.ts'
import { Town } from '../src/physics/town.ts'
import { blocks, city } from './support/city.mjs'
import { route } from './support/route.mjs'

await R.init()
const town = new Town({ blocks, bounds: city.bounds })
// Three neighbours and the two ends of the longest journey are enough here; each landmark has its own tests.
const places = ['hemisferic', 'museu', 'ajuntament', 'serrans'].map((id) => PLACEMENTS.find((p) => p.id === id))
const index = (id) => places.findIndex((p) => p.id === id)
const using = (run, start = 0) => {
  const world = new World(town, start, places)
  try { run(world) } finally { world.sims.forEach((s) => s.dispose()) }
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
/** Steer along a list of points as a player would, with the keys only. */
function drive(world, path, limit, each = () => {}) {
  let next = 0, steps = 0
  for (; steps < limit && next < path.length; steps++) {
    const d = world.driver, [x, z] = path[next], dx = x - d.x, dz = z - d.z
    if (Math.hypot(dx, dz) < 9) { next++; continue }
    const error = wrap(Math.atan2(dz, -dx) - d.heading), turn = Math.max(-1, Math.min(1, error * 3))
    const input = { ...idle, throttle: Math.abs(error) < 0.6 ? 1 : 0, steer: turn, boost: Math.abs(error) < 0.2 }
    world.sim.step({ turn: 0, lift: 0, pull: false, ...input }, undefined, world.sim.arsenal.active ? input : undefined)
    world.sim.drain()
    each(world.roam(), d)
  }
  return { arrived: next === path.length, steps }
}

test('a tank drives from the Hemisfèric to the town hall square through the streets, without a jump', () => using((world) => {
  world.swap('tank')
  const from = world.driver, goal = index('ajuntament'), path = route(world, [from.x, from.z], [-2440, 195], 4)
  assert.ok(path, 'there is a way through the streets')
  let hands = 0
  const { arrived, steps } = drive(world, path, 60 * 420, (passed, before) => {
    const now = world.driver
    assert.ok(Math.hypot(now.x - before.x, now.z - before.z) < 1, 'continuous')
    assert.ok(Math.abs(wrap(now.heading - before.heading)) < 0.1)
    assert.equal(world.sim.tool, 'tank')
    if (passed) hands++
  })
  assert.ok(arrived, `stopped at ${JSON.stringify(world.driver)}`)
  assert.ok(hands >= 1)
  assert.equal(world.current, goal)
  assert.ok(world.sims.every((s) => s.structure.detached === 0), 'driving past damages nothing')
  console.log(`# ${Math.round(steps / 60)} s de trayecto`)
}))

test('the crane also crosses from one landmark to the next, with its ball and one joint', () => using((world) => {
  const ball = () => world.sim.crane.ball.translation()
  const path = route(world, [world.driver.x, world.driver.z], [330, 110], 8)
  let hands = 0
  drive(world, path, 60 * 120, (passed) => {
    if (passed) hands++
    const { tip, length } = world.sim.crane
    assert.ok(Math.hypot(ball().x - tip.x, ball().z - tip.z) < length * 0.6)
  })
  assert.ok(hands >= 1 && world.current === index('museu'))
  assert.equal(world.sim.tool, 'crane')
  assert.equal(world.sim.world.impulseJoints.len(), 1)
}))

test('ordinary buildings stop machines and shots; the helicopter flies over them', () => using((world) => {
  world.swap('tank')
  const { x, z } = world.driver
  // Straight into the façades beside the square.
  for (let i = 0; i < 900; i++) { world.sim.step(undefined, undefined, { ...idle, throttle: -1, boost: true }); world.roam() }
  const d = world.driver
  assert.equal(town.push(d.x, d.z, 2.5, 0.5), undefined)
  assert.ok(Math.hypot(d.x - x, d.z - z) < 260)
  world.travel(world.current)
  world.swap('heli')
  for (let i = 0; i < 400; i++) world.sim.step(undefined, undefined, { ...idle, lift: 1 })
  const start = world.driver
  for (let i = 0; i < 900; i++) { world.sim.step(undefined, undefined, { ...idle, throttle: -1 }); world.roam() }
  assert.ok(Math.hypot(world.driver.x - start.x, world.driver.z - start.z) > 200)
}, 2))

test('fast travel, change of machine and rebuilding keep each landmark independent', () => using((world) => {
  const museu = index('museu'), serrans = index('serrans'), part = world.sims[museu].structure.parts[0]
  world.sims[museu].structure.impact(part.id, part.pos, 5)
  world.travel(serrans)
  assert.equal(world.current, serrans)
  assert.ok(world.distance(serrans, world.driver.x, world.driver.z) < 60)
  for (const tool of ['tank', 'heli', 'excavator', 'crane']) {
    const before = world.driver
    world.swap(tool)
    assert.equal(world.sim.tool, tool)
    assert.ok(Math.hypot(world.driver.x - before.x, world.driver.z - before.z) < 12, tool)
  }
  world.travel(museu)
  for (let i = 0; i < 120; i++) world.sim.step()
  assert.ok(world.sims[museu].structure.detached > 0 && world.percent >= 0)
  const at = world.driver
  world.rebuild(museu)
  assert.equal(world.sims[museu].structure.detached, 0)
  assert.ok(Math.hypot(world.driver.x - at.x, world.driver.z - at.z) < 0.01, 'the machine stays')
}))

test('a shot reaches a landmark that is not in charge, and its ruins settle', () => using((world) => {
  world.swap('tank')
  const other = index('museu'), sim = world.sims[other], target = sim.structure.parts.find((p) => !p.needed)
  assert.notEqual(world.current, other)
  const weapon = world.sim.arsenal.craft.weapons[1], out = world.sim.outside
  const c = Math.cos(places[other].yaw), s = Math.sin(places[other].yaw), [ox, oz] = places[other].origin
  const at = { x: ox + target.pos.x * c + target.pos.z * s, z: oz - target.pos.x * s + target.pos.z * c }
  // Hemisfèric works in the axes of the map, displaced fifty metres.
  assert.ok(out.touch({ x: at.x - 50, y: target.pos.y, z: at.z }, 1))
  out.explode({ x: at.x - 50, y: target.pos.y, z: at.z }, { x: 1, y: 0, z: 0 }, { ...weapon, energy: 9 })
  let moved = 0
  for (let i = 0; i < 12 * 60 + 5; i++) moved += world.settle().includes(other) ? 1 : 0
  assert.ok(sim.structure.detached > 0)
  assert.equal(moved, 12 * 60)
  assert.ok(world.resting(other))
}))

test('every machine keeps the landmark it was sent to, also where work sites overlap', () => {
  const world = new World(new Town({ blocks, bounds: city.bounds }))
  try {
    for (const tool of ['crane', 'excavator', 'tank', 'turret', 'heli']) {
      world.swap(tool)
      for (const [i, p] of PLACEMENTS.entries()) {
        world.travel(i)
        world.sim.step()
        world.roam()
        assert.equal(world.place.id, p.id, tool)
      }
    }
    // Turned round, the crane of the Museu works on the bridge behind it.
    world.travel(3)
    world.swap('crane')
    for (let i = 0; i < 620 && world.place.id === 'museu'; i++) { world.sim.step({ turn: 1, lift: 0, pull: false }); world.roam() }
    assert.equal(world.place.id, 'assut')
  } finally { world.sims.forEach((s) => s.dispose()) }
})
