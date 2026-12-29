import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { BLOCK } from './support/block.mjs'
import { hemisfericSite } from '../src/mission/hemisferic.ts'
import { CRAFTS, CRAFT_IDS, idle } from '../src/physics/arsenal.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached } from '../src/physics/structure.ts'

await R.init()
const run = (sim, steps, pilot = idle, each = () => {}) => {
  for (let i = 0; i < steps; i++) {
    each(i)
    sim.step(undefined, undefined, typeof pilot === 'function' ? pilot(i) : pilot)
    sim.drain()
  }
}

test('selecting a machine leaves only its own colliders, and coming back restores the crane', () => {
  const sim = new Simulation(BLOCK)
  try {
    const bodies = sim.world.bodies.len()
    for (const id of CRAFT_IDS) {
      sim.select(id)
      assert.equal(sim.tool, id)
      assert.equal(sim.arsenal.craft, CRAFTS[id])
      assert.ok(!sim.crane.ball.isEnabled() && !sim.excavator.active)
      assert.equal(sim.world.bodies.len(), bodies)
    }
    sim.selectExcavator(true)
    assert.ok(sim.excavator.active && !sim.arsenal.active && !sim.crane.ball.isEnabled())
    sim.selectExcavator(false)
    assert.ok(sim.tool === 'crane' && sim.crane.ball.isEnabled())
    sim.crane.swing()
    for (let i = 0; i < 160; i++) sim.step()
    assert.ok(sim.contacts > 0, 'the crane still works')
  } finally { sim.dispose() }
})

for (const id of CRAFT_IDS.filter((id) => CRAFTS[id].weapons.length))
  test(`${id}: both weapons bring pieces down on a large site`, () => {
    for (const slot of [0, 1]) {
      const sim = new Simulation(hemisfericSite)
      try {
        sim.select(id)
        const a = sim.arsenal
        run(sim, 60 * 14, () => {
          const e = Math.atan2(a.aim.z - a.z, a.x - a.aim.x) - a.heading
          return { ...idle, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2)), fire: !slot, special: !!slot }
        }, () => { a.aim = { ...sim.structure.parts[Math.max(0, sim.nearestTarget())].pos } })
        assert.ok(sim.structure.detached > 3, `${a.craft.weapons[slot].name}: ${sim.structure.detached}`)
        assert.ok([a.x, a.y, a.z, a.heading].every(Number.isFinite))
      } finally { sim.dispose() }
    }
  })

test('a click waits for the barrel, then fires exactly once', () => {
  const sim = new Simulation(BLOCK)
  try {
    sim.select('tank')
    const a = sim.arsenal
    a.aim = { x: a.x, y: 2, z: 60 }
    sim.arsenal.trigger()
    run(sim, 5)
    assert.equal(a.count, 0)
    run(sim, 120)
    assert.equal(a.count, 1)
    assert.ok(Math.abs(Math.abs(a.yaw) - Math.PI / 2) < 0.05)
  } finally { sim.dispose() }
})

test('without shots, driving clear of the building causes no damage; ramming does', () => {
  const sim = new Simulation(BLOCK)
  try {
    sim.select('tank')
    const start = sim.arsenal.x
    run(sim, 60, { ...idle, throttle: -1 })
    assert.ok(sim.arsenal.x > start + 2)
    assert.equal(sim.contacts, 0)
    run(sim, 420, { ...idle, throttle: 1 })
    assert.ok(sim.contacts > 0 && sim.structure.detached > 0)
    assert.equal(sim.arsenal.count, 0)
  } finally { sim.dispose() }
})

test('machines roam without limits, faster in high gear, and the helicopter keeps to its flight levels', () => {
  const sim = new Simulation(BLOCK)
  try {
    sim.select('tank')
    const start = sim.arsenal.x
    run(sim, 900, { ...idle, throttle: -1 })
    assert.ok(sim.arsenal.x > start + 60 && !sim.arsenal.blocked)
    sim.select('heli')
    const c = CRAFTS.heli
    run(sim, 900, { ...idle, throttle: 1, lift: 1, boost: true }, () => assert.ok(sim.arsenal.y >= c.low && sim.arsenal.y <= c.high))
    assert.ok(sim.arsenal.speed > c.speed * 1.5)
    assert.ok(Math.hypot(sim.arsenal.x, sim.arsenal.z) > 350)
  } finally { sim.dispose() }
})

test('leaving an objective stops its machine; targets are always standing pieces', () => {
  const sim = new Simulation(hemisfericSite)
  try {
    sim.select('heli')
    run(sim, 30, { ...idle, fire: true })
    sim.arsenal.halt()
    const { x, z, count } = sim.arsenal
    for (let i = 0; i < 60; i++) sim.step()
    assert.deepEqual([sim.arsenal.x, sim.arsenal.z, sim.arsenal.count, sim.arsenal.shots.length], [x, z, count, 0])
    assert.ok(attached(sim.structure.parts[sim.nearestTarget()]))
    for (const p of sim.structure.parts) p.state = 'rubble'
    assert.equal(sim.nearestTarget(), -1)
  } finally { sim.dispose() }
})
