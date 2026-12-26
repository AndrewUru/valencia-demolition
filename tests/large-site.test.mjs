import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { assutSite } from '../src/mission/assut.ts'
import { hemisfericSite } from '../src/mission/hemisferic.ts'
import { VARA } from '../src/mission/site.ts'
import { neutral } from '../src/physics/excavator.ts'
import { Simulation } from '../src/physics/simulation.ts'

await R.init()
const using = (site, run) => {
  const sim = new Simulation(site)
  try { run(sim) } finally { sim.dispose() }
}

test('holding a turn at its limit crawls the heavy crane sideways, within bounds', () => {
  using(hemisfericSite, (sim) => {
    for (let i = 0; i < 1500; i++) sim.step({ turn: 1, lift: 0, pull: false })
    assert.equal(sim.crane.z, hemisfericSite.rig.travel)
    for (let i = 0; i < 2400; i++) sim.step({ turn: -1, lift: 0, pull: false })
    assert.equal(sim.crane.z, -hemisfericSite.rig.travel)
    assert.equal(sim.structure.progress, 0)
  })
})

test('the original crane keeps to its own line', () => {
  using(VARA, (sim) => {
    for (let i = 0; i < 300; i++) sim.step({ turn: 1, lift: 0, pull: false })
    assert.equal(sim.crane.z, 0)
  })
})

for (const [name, site] of [['Hemisfèric', hemisfericSite], ['bridge', assutSite]])
  test(`the excavator reaches the ${name}, damages it and is stopped by it`, () => {
    using(site, (sim) => {
      sim.selectExcavator(true)
      // Line up with an abutment on the bridge; the tip of the roof is on the axis.
      if (site === assutSite) sim.excavator.z = 6
      const drive = { ...neutral, throttle: 1 }
      for (let i = 0; i < 900 && !sim.structure.detached; i++) {
        if (sim.excavator.blocked) sim.excavator.scoop()
        sim.step(undefined, sim.excavator.timer ? neutral : drive)
      }
      assert.ok(sim.excavator.strikes > 0)
      assert.ok(sim.structure.detached > 0)
    })
  })
