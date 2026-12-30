import { idle } from '../../src/physics/arsenal.ts'
import { readFileSync } from 'node:fs'
import { detailFrom, roadsFrom } from '../../src/geo/roads.ts'
import { toLocal } from '../../src/mission/frame.ts'
import { PLACEMENTS } from '../../src/mission/landmarks.ts'
import { CAR_START } from '../../src/mission/spots.ts'
import { World } from '../../src/mission/world.ts'
import { Town } from '../../src/physics/town.ts'
import { Network } from '../../src/traffic/network.ts'
import { Traffic, touch } from '../../src/traffic/traffic.ts'
import { passes, terrain } from './city.mjs'

export const source = readFileSync(new URL('../../src/geo/roads.json', import.meta.url), 'utf8')
export const net = new Network(passes.bind(roadsFrom(source))).learn(detailFrom(source)), town = new Town({ ...terrain, bridge: net.bridge })
const serrans = PLACEMENTS.find((p) => p.id === 'serrans')
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const corners = (c) => [-1, -0.6, -0.2, 0.2, 0.6, 1].flatMap((u) => [[u, 1], [u, -1]]).map(([a, b]) => {
  const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), u = (a * c.length) / 2, v = b * c.half
  return [c.x + fx * u - fz * v, c.z + fz * u + fx * v]
})
export const overlap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < (a.length + b.length) / 2 + 1.5 && (corners(b).some(([x, z]) => touch(a, x, z, 0.02)) || corners(a).some(([x, z]) => touch(b, x, z, 0.02)))
/** World with a single landmark, so that each test starts quickly, and the car on its starting lane. */
export function drive(amount, seed, places = [serrans]) {
  const world = new World(town, places.indexOf(serrans), places)
  world.traffic = new Traffic(net, amount, (x, z, r, y) => town.push(x, z, r, y + 0.5), seed)
  world.traffic.floor = (x, z, from) => town.height(x, z, from)
  world.sim.select('car')
  const { link, s } = net.nearest(...CAR_START), p = net.of[link].at(-1).path.at(s)
  world.sim.place(...toLocal(serrans, p.x, p.z), Math.atan2(p.dz, -p.dx) - serrans.yaw)
  return world
}
export const close = (world) => world.sims.forEach((s) => s.dispose())

/** Drive along a line as a player would, some metres ahead at a time. */
export const follow = (world, path, steps, fast, each) => {
  for (let i = 0; i < steps; i++) {
    const d = world.driver, s = path.near(d.x, d.z).s
    if (path.length - s < 6) return true
    const q = path.at(Math.min(path.length, s + 9)), error = wrap(Math.atan2(q.z - d.z, d.x - q.x) - d.heading)
    world.sim.step(undefined, undefined, { ...idle, throttle: world.sim.arsenal.speed < fast ? 1 : 0, steer: Math.max(-1, Math.min(1, error * 3)) })
    each(world.driver)
  }
  return false
}
