import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Simulation } from '../src/physics/simulation.ts'
import { VARA } from '../src/mission/site.ts'
import { PLACEMENTS } from '../src/mission/complex.ts'
import { CRAFT_IDS, idle } from '../src/physics/arsenal.ts'

await R.init()
if (!global.gc) throw new Error('Use npm run test:memory')
const samples = []
const cycles = 60
const sites = [{ id: 'vara', site: VARA }, ...PLACEMENTS]
for (let round = 1; round <= cycles; round++) {
  for (const { id, site } of sites) {
    const sim = new Simulation(site)
    assert.equal(sim.world.bodies.len(), sim.structure.parts.length + 5)
    // Floor, ball, four tracks (both machines) and five excavator bucket plates.
    assert.equal(sim.world.colliders.len(), sim.structure.parts.length + 11)
    assert.equal(sim.world.impulseJoints.len(), 1)
    const craft = round % 3 === 0 && CRAFT_IDS[(round / 3) % CRAFT_IDS.length]
    if (craft) {
      sim.select(craft)
      sim.arsenal.aim = { ...sim.structure.parts[sim.nearestTarget()].pos }
    } else if (round % 2) {
      sim.selectExcavator(true)
      sim.excavator.scoop()
    } else sim.crane.swing()
    // The full crane playthroughs live in tests. Here force a support impact on
    // large sites so every lifecycle also exercises detached hulls and cleanup.
    if (site !== VARA || craft) {
      const foot = sim.structure.parts.find((p) => !p.needed)
      sim.structure.impact(foot.id, foot.pos, 3)
    }
    for (let i = 0; i < 100; i++) {
      sim.step(undefined, undefined, craft ? { ...idle, fire: true, special: true } : undefined)
      sim.drain()
    }
    assert.ok(sim.structure.detached > 0, id)
    sim.selectExcavator(!sim.excavator.active)
    sim.step()
    sim.dispose()
  }
  if (round % 10 === 0) {
    await new Promise((resolve) => setImmediate(resolve))
    global.gc()
    const { heapUsed, external, arrayBuffers } = process.memoryUsage()
    samples.push({ round, heapUsed, external, arrayBuffers })
  }
}
console.table(samples)
console.log(`${cycles} rebuilds per site: ${sites.map((s) => s.id).join(', ')} (${cycles * sites.length} worlds)`)
const start = samples[1],
  end = samples.at(-1)
// Catch steady multi-MB growth without mistaking JIT warm-up for leaked worlds.
assert.ok(end.heapUsed - start.heapUsed < 4 * 1024 ** 2, 'JS heap grew by over 4 MiB')
assert.ok(end.external - start.external < 4 * 1024 ** 2, 'External memory grew by over 4 MiB')
