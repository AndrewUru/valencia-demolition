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

test('turning the upper carriage never drives either crane sideways', () => {
  for (const site of [VARA, hemisfericSite]) using(site, (sim) => {
    for (let i = 0; i < 700; i++) sim.step({ turn: 1, lift: 0, pull: false })
    assert.equal(sim.crane.z, 0)
    assert.equal(sim.crane.x, site.rig.machineX)
    assert.equal(sim.crane.heading, 0)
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
