import { toLocal } from '../../src/mission/frame.ts'
import { idle } from '../../src/physics/arsenal.ts'
import { Career } from '../../src/story/career.ts'
import { cityOf } from '../../src/story/places.ts'
import { Path } from '../../src/traffic/network.ts'
import { Police } from '../../src/traffic/police.ts'
import { Signals } from '../../src/traffic/signals.ts'
import { drive, net, town, wrap } from './traffic.mjs'

export const city = cityOf(net)
export const sight = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az); return l < 0.1 || town.ray({ x: ax, y: 1.4, z: az }, { x: (bx - ax) / l, y: 0, z: (bz - az) / l }, l) === undefined }
/** The whole game without a screen: city, traffic, lights, police and story, with somebody who drives with the keys. */
export class Rider {
  constructor(tool = 'scooter', seed = 7, save, cars = 16) {
    this.world = drive(cars, seed)
    this.world.sim.select(tool)
    this.traffic = this.world.traffic
    this.traffic.signals = new Signals(net)
    this.police = new Police(this.traffic, net, sight, seed)
    this.career = new Career(city, save, seed)
    this.time = 0; this.near = 0; this.still = 0; this.log = []
  }
  put([x, z]) {
    const { link, s } = net.nearest(x, z, undefined, 260), p = net.of[link].at(-1).path.at(s), { place, sim } = this.world
    sim.place(...toLocal(place, p.x, p.z), Math.atan2(p.dz, -p.dx) - place.yaw)
    sim.arsenal.speed = 0
    this.traffic.clear(); this.police.reset()
    this.traffic.fill(p.x, p.z)
    this.path = undefined
  }
  get at() { return this.world.driver }
  /** One step with these keys. `hidden` stands for a place where nobody can see. */
  step(input, hidden = false) {
    const { world, police, career } = this, a = world.sim.arsenal
    world.sim.step(undefined, undefined, { ...idle, ...input })
    world.roam()
    world.sim.drain()
    const d = world.driver
    police.step({ x: d.x, z: d.z, speed: Math.abs(a.speed), heading: d.heading, hidden }, () => false, this.crash ?? 0)
    const before = a.speed
    world.flow()
    this.crash = Math.max(0, Math.abs(before) - Math.abs(a.speed))
    career.knock(Math.max(this.crash, a.bump))
    career.step({ x: d.x, z: d.z, speed: a.speed, heat: police.level }, 1 / 60)
    for (const e of police.events.splice(0)) { this.log.push([this.time | 0, 'policía', e.kind, e.why ?? '']); if (e.kind === 'busted') career.busted() }
    for (const n of career.news.splice(0)) {
      if (n.kind === 'heat') police.raise(n.level)
      if (n.kind === 'goal') this.path = undefined
      if (n.kind !== 'talk' && n.kind !== 'goal') this.log.push([this.time | 0, n.kind, n.title ?? n.why ?? n.text ?? n.level ?? '', n.paid ?? ''])
    }
    this.traffic.events.length = 0
    this.time += 1 / 60
  }
  /** Keys of somebody careful who follows the arrows, waits behind others and stops at the red light. */
  keys(to, top = 99, lawful = true) {
    const d = this.at, a = this.world.sim.arsenal
    if (!this.path || this.to !== to || this.lost > 14) {
      const way = net.route(net.nearest(d.x, d.z, d.heading), net.nearest(...to, undefined, 260))
      if (!way) return { throttle: 0.0 }
      this.path = new Path(way.points); this.near = 0; this.to = to
    }
    const { path } = this, back = Math.min(5, this.near), q = new Path(path.cut(Math.max(0, this.near - 5), Math.min(path.length, this.near + 40) + 0.01)).near(d.x, d.z)
    this.near += q.s - back; this.lost = q.d
    const left = Math.hypot(to[0] - d.x, to[1] - d.z), v = Math.abs(a.speed), aim = left < 16 ? { x: to[0], z: to[1] } : path.at(Math.min(path.length, this.near + 4 + v * 0.55)), e = wrap(Math.atan2(aim.z - d.z, d.x - aim.x) - d.heading)
    const fx = -Math.cos(d.heading), fz = Math.sin(d.heading), wide = a.craft.id === 'scooter' ? 1.5 : 2.1
    const ahead = this.traffic.cars.some((c) => { const u = (c.x - d.x) * fx + (c.z - d.z) * fz, w = Math.abs((c.x - d.x) * -fz + (c.z - d.z) * fx); return u > 0 && u < c.length / 2 + 3 + v * 1.2 && w < wide })
    const { link, d: off } = net.nearest(d.x, d.z, d.heading, 30), lane = net.of[link][0], end = lane.path.length - lane.stop - lane.path.near(d.x, d.z).s
    const red = lawful && off < 7 && end > 1 && end < 4 + v * 1.6 && this.traffic.signals.light(lane) !== 'green' && this.traffic.signals.light(lane)
    const limit = Math.min(top, lawful && off < 9 ? net.links[link].speed + 4 : 99, left < 10 ? 0 : left < 30 ? 5 : 99, ...path.slow.filter((s) => s.s > this.near && s.s < this.near + 8 + v * 2).map((s) => Math.max(4, s.v * 1.15)))
    this.still = v < 0.2 && !red ? this.still + 1 / 60 : 0
    const push = this.still > 12 ? 1 : ahead || red ? (v > 0.3 ? -1 : 0) : Math.sign(Math.round((limit - a.speed) * 2))
    return { throttle: limit === 0 && v < 0.4 ? 0 : push, steer: Math.abs(e) < 0.02 ? 0 : Math.sign(e) }
  }
}
