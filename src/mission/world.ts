import type { Point } from '../config.ts'
import { Simulation, type Outside, type ToolId } from '../physics/simulation.ts'
import type { Town } from '../physics/town.ts'
import type { Body, Traffic } from '../traffic/traffic.ts'
import { PLACEMENTS, type Placement } from './landmarks.ts'
import { toComplex, toLocal } from './frame.ts'

/** Seconds that the ruins of a landmark keep moving after the last blow from outside. */
const SETTLE = 12 * 60
type Box = { x0: number; x1: number; z0: number; z1: number; top: number }

/**
 * The whole city. Each landmark keeps its own physics in its own working frame;
 * the machine always belongs to the nearest one and carries on without a stop
 * when another becomes nearer. The rest of the city only stands in the way.
 */
export class World {
  readonly sims: Simulation[] = []
  current: number
  /** Steps left for each landmark damaged while the machine was elsewhere. */
  private restless: number[]
  private boxes: Box[] = []
  readonly town: Town
  /** Cars in the streets open to traffic, if there are any. */
  traffic?: Traffic
  readonly places: readonly Placement[]
  constructor(town: Town, start = 0, places: readonly Placement[] = PLACEMENTS) {
    this.town = town
    this.places = places
    this.current = start
    this.restless = places.map(() => 0)
    places.forEach((_, i) => { this.sims[i] = this.build(i) })
  }
  get sim() { return this.sims[this.current] }
  get place() { return this.places[this.current] }
  /** Position and heading of the machine on the map. */
  get driver() {
    const d = this.sim.driver, [x, z] = toComplex(this.place, d.x, d.z)
    return { x, z, y: this.sim.arsenal.craft ? this.sim.arsenal.y : 0, heading: d.heading + this.place.yaw }
  }
  /** Where the machine works: under its boom, at its bucket or some way ahead. */
  private get reach() {
    const { sim } = this, { crane: c, excavator: e, arsenal: a } = sim
    const [x, z] = sim.tool === 'crane' ? [c.tip.x, c.tip.z]
      : sim.tool === 'excavator' ? [e.x - 6 * Math.cos(e.yaw), e.z + 6 * Math.sin(e.yaw)]
        : [a.x - 20 * Math.cos(a.heading), a.z + 20 * Math.sin(a.heading)]
    return toComplex(this.place, x, z)
  }
  private build(i: number) {
    const sim = new Simulation(this.places[i].site, this.outside(i))
    const parts = sim.structure.parts, edge = (f: (p: (typeof parts)[number]) => number) => Math.max(...parts.map(f))
    this.boxes[i] = {
      x0: -edge((p) => p.size.x / 2 - p.pos.x), x1: edge((p) => p.pos.x + p.size.x / 2),
      z0: -edge((p) => p.size.z / 2 - p.pos.z), z1: edge((p) => p.pos.z + p.size.z / 2), top: edge((p) => p.pos.y + p.size.y / 2),
    }
    // Queries only see colliders after a first step.
    sim.world.step()
    return sim
  }
  /** Distance on the ground from a point of the map to the outline box of a landmark. */
  distance(i: number, x: number, z: number) {
    const b = this.boxes[i], [u, v] = toLocal(this.places[i], x, z)
    return Math.hypot(Math.max(b.x0 - u, 0, u - b.x1), Math.max(b.z0 - v, 0, v - b.z1))
  }
  private outside(i: number): Outside {
    const here = this.places[i], turn = (d: Point, yaw: number): Point => {
      const c = Math.cos(yaw), s = Math.sin(yaw)
      return { x: d.x * c + d.z * s, y: d.y, z: d.z * c - d.x * s }
    }
    const out = (p: Point): Point => { const [x, z] = toComplex(here, p.x, p.z); return { x, y: p.y, z } }
    const into = (j: number, p: Point): Point => { const [x, z] = toLocal(this.places[j], p.x, p.z); return { x, y: p.y, z } }
    const others = (p: Point, reach: number, visit: (sim: Simulation, j: number, local: Point) => void) => {
      this.sims.forEach((sim, j) => {
        if (j !== i && p.y - reach < this.boxes[j].top && this.distance(j, p.x, p.z) < reach) visit(sim, j, into(j, p))
      })
    }
    return {
      ray: (from, dir, max) => {
        const at = out(from), way = turn(dir, here.yaw)
        let best = max, hit = false
        const seen = this.town.ray(at, way, best)
        if (seen !== undefined) { best = seen; hit = true }
        this.sims.forEach((sim, j) => {
          if (j === i || !crosses(this.boxes[j], into(j, at), turn(way, -this.places[j].yaw), best)) return
          const d = sim.cast(into(j, at), turn(way, -this.places[j].yaw), best)
          if (d !== undefined && d < best) { best = d; hit = true }
        })
        return hit ? best : undefined
      },
      push: (x, z, radius, low) => {
        const free = this.town.push(...toComplex(here, x, z), radius, low)
        if (!free) return
        const [u, v] = toLocal(here, ...free)
        return { x: u, z: v }
      },
      touch: (at, radius) => {
        let found = false
        others(out(at), radius, (sim, _, p) => { found ||= sim.touches(p, radius) })
        return found
      },
      height: (x, z, from) => this.town.height(...toComplex(here, x, z), from),
      explode: (at, dir, weapon) => {
        const p = out(at), way = turn(dir, here.yaw)
        const deck = this.town.bridge?.height(p.x, p.z, p.y + 0.25) ?? 0
        if (p.y < deck + 6 && (p.y > -1.2 || this.town.passes?.under(p.x, p.z, p.y))) this.traffic?.blast(p.x, p.z, weapon.radius * 5, weapon.energy, Math.min(deck, p.y))
        others(p, weapon.radius * 12, (sim, j, local) => {
          sim.strike(local, turn(way, -this.places[j].yaw), weapon)
          this.restless[j] = SETTLE
        })
      },
    }
  }
  /** Road below the streets on which the machine is, if any. */
  get below() { const { x, y, z } = this.driver; return this.town.passes?.under(x, z, y) }
  /** Elevation on the road, without counting flight or scenery. */
  get roadY() {
    const { x, y, z } = this.driver
    return this.town.bridge?.height(x, z, y + 0.5) ?? Math.min(0, y)
  }
  /** Machine at the controls as the traffic sees it. Nothing while it flies or down in the riverbed. */
  get body(): Body | undefined {
    const { sim } = this, a = sim.arsenal, { x, z, heading } = this.driver
    if (a.craft && (a.y > this.roadY + 4 || (a.y < -1.5 && !this.below))) return
    const car = a.craft?.mode === 'road', wheels = a.craft?.wheels, reach = wheels?.reach ?? 0, dx = -Math.cos(heading), dz = Math.sin(heading)
    const speed = a.craft ? a.speed : sim.excavator.active ? sim.excavator.speed : sim.crane.speed
    const radius = a.craft?.radius ?? (sim.excavator.active ? 2.2 : 3 * sim.site.rig.chassis)
    return { x, z, y: this.roadY, vx: dx * speed, vz: dz * speed, radius, heavy: !car, mass: wheels?.mass, circles: car ? [[x + dx * reach, z + dz * reach], [x - dx * reach, z - dz * reach]] : [[x, z]] }
  }
  /** Advance the traffic around the machine, which gives way if it is a car and hits another. */
  flow(seen?: (x: number, z: number, y?: number) => boolean) {
    const push = this.traffic?.step(this.body, this.driver, seen), a = this.sim.arsenal
    if (!push || a.craft?.mode !== 'road') return
    const { x, z } = this.driver, [u, v] = toLocal(this.place, x + push.dx, z + push.dz)
    a.x = u; a.z = v
    a.speed -= Math.sign(a.speed) * Math.min(Math.abs(a.speed), push.loss)
  }
  /** Hand the machine over when it turns to another landmark. Returns the previous one. */
  roam(): { from: number; move: (p: Point) => Point; turn: number } | undefined {
    const [x, z] = this.reach, sim = this.sim
    // Never in the middle of a blow.
    if (sim.crane.timer > 0 || sim.crane.aiming || (sim.excavator.active && sim.excavator.timer > 0)) return
    const near = this.places.map((_, i) => this.distance(i, x, z)), mine = near[this.current]
    const best = near.indexOf(Math.min(...near))
    if (best === this.current || near[best] > mine - 8) return
    return this.hand(best)
  }
  private hand(to: number) {
    const from = this.current, a = this.places[from], b = this.places[to], turn = a.yaw - b.yaw
    const move = (p: Point): Point => { const [x, z] = toLocal(b, ...toComplex(a, p.x, p.z)); return { x, y: p.y, z } }
    this.sims[to].adopt(this.sims[from], move, turn)
    this.sims[from].crane.halt()
    this.sims[from].arsenal.halt()
    this.current = to
    this.restless[from] = SETTLE
    this.restless[to] = 0
    return { from, move, turn }
  }
  /** Go straight to the working position in front of a landmark. */
  travel(to: number) {
    const tool = this.sim.tool
    this.sim.crane.halt()
    this.sim.arsenal.halt()
    if (to !== this.current) this.restless[this.current] = SETTLE
    this.current = to
    const { site } = this.places[to], sim = this.sim, front = sim.standingEdge
    const x = tool === 'crane' ? site.rig.startX ?? site.rig.machineX : tool === 'excavator' ? site.digger?.x ?? front + 12 : front + 28
    const y = sim.arsenal.y
    sim.select(tool)
    if (sim.arsenal.craft) sim.arsenal.y = sim.arsenal.craft.mode === 'hover' ? Math.max(y, sim.arsenal.craft.start) : 0
    sim.place(x, tool === 'excavator' ? site.digger?.z ?? 0 : 0, 0)
  }
  /** Change machine on the spot. The crane and the excavator need the level of the streets, so not in the riverbed. */
  swap(tool: ToolId) {
    const sim = this.sim, { x, z, heading } = sim.driver, at = this.driver
    if (tool === sim.tool) return true
    const deck = this.town.bridge?.height(at.x, at.z, at.y + 0.6)
    const low = deck ?? this.town.height(at.x, at.z, Math.min(at.y, 0) + 0.6)
    if ((low < -0.3 || (deck ?? 0) > 0.3) && (tool === 'crane' || tool === 'excavator')) return false
    sim.select(tool)
    const c = sim.arsenal.craft
    if (c) sim.arsenal.y = c.mode === 'hover' ? Math.max(c.start, low + 3) : low
    sim.place(x, z, heading)
    return true
  }
  rebuild(i: number) {
    const old = this.sims[i], next = this.build(i)
    // The machine stays where it was unless the landmark rises on that very spot.
    if (i === this.current) {
      next.adopt(old, (p) => ({ ...p }), 0)
      const d = next.driver
      if (next.touches({ x: d.x, y: 4, z: d.z }, 5)) { this.sims[i] = next; this.travel(i) }
    }
    old.dispose()
    this.sims[i] = next
    this.restless[i] = 0
  }
  /** Advance the ruins left behind. Returns the landmarks that moved. */
  settle() {
    const moved: number[] = []
    this.restless.forEach((n, i) => {
      if (n <= 0 || i === this.current) return
      this.restless[i]--
      this.sims[i].step()
      moved.push(i)
    })
    return moved
  }
  resting(i: number) { return i !== this.current && this.restless[i] <= 0 }
  get percent() {
    const total = this.sims.reduce((n, s) => n + s.structure.parts.length, 0), done = this.sims.reduce((n, s) => n + s.structure.detached, 0)
    return Math.floor((done * 100) / total)
  }
}
/** Whether a line meets the box of a landmark before `max`. */
function crosses(b: Box, from: Point, dir: Point, max: number) {
  let lo = 0, hi = max
  for (const [p, d, a, z] of [[from.x, dir.x, b.x0, b.x1], [from.y, dir.y, 0, b.top], [from.z, dir.z, b.z0, b.z1]]) {
    if (Math.abs(d) < 1e-9) { if (p < a || p > z) return false; continue }
    const u = (a - p) / d, v = (z - p) / d
    lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v))
  }
  return lo <= hi
}
