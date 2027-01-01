import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { railFrom } from '../src/geo/rail.ts'
import { onRails, platforms, portals } from '../src/rail/lay.ts'
import { Railway } from '../src/rail/railway.ts'
import { board, boardable, Ride } from '../src/rail/ride.ts'
import { DEEP } from '../src/rail/route.ts'
import { Traffic } from '../src/traffic/traffic.ts'
import { toComplex } from '../src/mission/frame.ts'
import { nordFrame } from '../src/mission/nord.ts'
import { Town } from '../src/physics/town.ts'
import { net, town } from './support/traffic.mjs'

const map = railFrom(readFileSync(new URL('../src/geo/rail.json', import.meta.url), 'utf8'))
const fresh = () => { const r = new Railway(map); r.fill(); return r }
const run = (r, seconds, each) => { for (let t = 0; t < seconds; t += 0.1) { r.step(0.1); each?.(t) } }

test('the lines of the four networks are there, in both directions and with their stations', () => {
  const r = new Railway(map), has = (s) => new Set(r.routes.filter((l) => l.system === s).map((l) => l.ref))
  assert.deepEqual([...has('metro')].sort(), ['L1', 'L2', 'L3', 'L5', 'L7', 'L9'])
  assert.deepEqual([...has('tram')].sort(), ['L10', 'L4', 'L6'])
  assert.deepEqual([...has('cercanias')].sort(), ['C-1', 'C-2', 'C-3', 'C-5', 'C-6'])
  assert.equal(r.routes.filter((l) => l.system === 'ave').length, 2)
  for (const l of r.routes) {
    assert.ok(l.stops.length > 0)
    l.stops.forEach((s, i) => assert.ok(s.name && s.s >= l.length && s.s <= l.path.length && (!i || s.s > l.stops[i - 1].s), `${l.ref} ${s.name}`))
  }
  assert.ok(r.routes.some((l) => l.stops.some((s) => s.name === 'Xàtiva')))
})
test('tracks go down gently, never above the street, and end where they were mapped', () => {
  for (const l of new Railway(map).routes) {
    let last = l.y(0)
    for (let s = 1; s < l.path.length; s++) {
      const y = l.y(s)
      assert.ok(y <= 0 && y >= -Math.max(...DEEP))
      // Steep only under the cover of a portal.
      assert.ok(Math.abs(y - last) < (Math.max(y, last) > -5.3 ? 0.16 : 0.051), `${l.ref} ${s}`)
      last = y
    }
  }
})
test('no surface line runs through a building', () => {
  for (const l of new Railway(map).routes) for (let s = 0; s < l.path.length; s += 3) {
    if (l.y(s) < 0) continue
    const p = l.path.at(s)
    const roof = town.bridge?.roof(p.x, p.z, 0), where = `${l.ref} at ${p.x | 0}, ${p.z | 0}`
    // A deck may span a track. The full space for the train and catenary must stay free.
    if (roof !== undefined) {
      assert.ok(roof > 6.3, where)
      assert.equal(town.height(p.x, p.z, 60), town.bridge.level(p.x, p.z), where)
    }
    assert.ok(town.height(p.x, p.z, roof === undefined ? 60 : roof) <= 0.5, where)
  }
})
test('forty minutes of service: trains never touch, never lock up, and every line keeps calling', () => {
  const r = fresh(), calls = new Map(), begun = Object.fromEntries(['cercanias', 'metro', 'tram'].map((s) => [s, r.count(s)]))
  let worst = 0
  run(r, 2400, (t) => {
    for (const v of r.trains) {
      worst = Math.max(worst, v.stuck)
      if (v.at) { const k = v.route.id; if (!calls.has(k)) calls.set(k, new Set()); calls.get(k).add(v.id + v.at) }
      assert.ok(v.s <= v.limit + 1e-6, 'past the track it had booked')
    }
    if (Math.round(t * 10) % 10) return
    // Below ground, bores of different depth cross; there the booking of each way is what counts.
    const ways = new Map()
    for (const v of r.trains) for (const w of v.route.ways) {
      const a = Math.max(w.s, v.s - v.route.length), b = Math.min(w.s + Math.abs(w.to - w.from), v.s)
      if (b <= a) continue
      const at = (s) => w.from + Math.sign(w.to - w.from) * (s - w.s), span = [at(a), at(b)].sort((x, y) => x - y), list = ways.get(w.way) ?? []
      for (const o of list) assert.ok(o.v === v || o.span[1] < span[0] + 0.5 || o.span[0] > span[1] - 0.5, `${v.route.ref} and ${o.v.route.ref} on way ${w.way}`)
      ways.set(w.way, [...list, { v, span }])
    }
    const cells = new Map()
    for (const v of r.trains) v.coaches.forEach((c) => {
      if (c.y < -4) return
      const i = Math.round(c.x / 26), j = Math.round(c.z / 26)
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of cells.get((i + a) + ',' + (j + b)) ?? [])
        if (o.v !== v && true) assert.ok(Math.hypot(o.c.x - c.x, o.c.z - c.z) > 2.4, `${v.route.ref} and ${o.v.route.ref} at ${c.x | 0}, ${c.z | 0}, ${c.y.toFixed(0)}`)
      const k = i + ',' + j
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push({ v, c })
    })
  })
  assert.ok(worst < 148, `waited ${worst} s`)
  for (const l of r.routes) assert.ok((calls.get(l.id)?.size ?? 0) >= 2, `${l.system} ${l.ref} to ${l.to}`)
  for (const [s, n] of Object.entries(begun)) assert.ok(r.count(s) > n * 0.5)
})
test('a train brakes before a machine on the track and goes on when it leaves', () => {
  const r = fresh()
  run(r, 12)
  const t = r.trains.find((v) => v.route.system === 'tram' && v.v > 8 && v.route.y(v.s + 160) === 0 && (v.route.stops[v.next]?.s ?? 0) - v.s > 150)
  assert.ok(t)
  const p = t.route.path.at(t.s + 110), wall = [{ x: p.x, z: p.z, r: 3 }], before = t.s
  for (let i = 0; i < 600; i++) r.step(0.1, undefined, wall)
  assert.equal(t.v, 0)
  assert.ok(before + 110 - t.s > 3.5 && t.s > before + 40, String(t.s - before))
  for (let i = 0; i < 300; i++) r.step(0.1)
  assert.ok(t.s > before + 112)
})
test('coaches on the street are walls for machines, and those underground are not', () => {
  const r = fresh(), t = r.trains.find((v) => v.route.system === 'tram' && v.coaches.every((c) => c.y === 0)), c = t.coaches[2]
  const own = new Town({ blocks: [], bounds: town.bounds })
  assert.ok(!own.push(c.x, c.z, 1))
  own.movers = r.walls(c.x, c.z, 60)
  const out = own.push(c.x, c.z, 1)
  assert.ok(out && Math.hypot(out[0] - c.x, out[1] - c.z) > 2)
  assert.ok(own.ray({ x: c.x + 3 * Math.sin(c.heading), y: 1.5, z: c.z + 3 * Math.cos(c.heading) }, { x: -Math.sin(c.heading), y: 0, z: -Math.cos(c.heading) }, 20) < 2.5)
  const deep = r.trains.find((v) => v.coaches.every((k) => k.y < -8)), d = deep.coaches[1]
  assert.ok(!r.walls(d.x, d.z, 8).some((b) => b.height < 0))
})
test('level crossings close before a train, open after it, and cars wait without being hit', () => {
  const r = fresh(), gates = net.lanes.flatMap((l) => r.crossings(l).map((g) => ({ g, l })))
  assert.ok(gates.length > 20)
  const seen = new Set()
  run(r, 200, () => { for (const { g } of gates) if (r.closed(g)) seen.add(g); else if (seen.has(g)) seen.add('open') })
  assert.ok(seen.size > gates.length * 0.4 && seen.has('open'))
  // A street with a crossing in the middle of a lane.
  const { g, l } = gates.filter(({ g, l }) => g.s > 40 && l.path.length - g.s > 12).sort((a, b) => b.l.link.rank - a.l.link.rank)[0]
  const traffic = new Traffic(net, 24, undefined, 3)
  traffic.closing = r.closing
  traffic.fill(g.x, g.z)
  let waited = 0, struck = 0
  for (let i = 0; i < 60 * 240; i++) {
    r.step(1 / 60, undefined, traffic.cars.map((c) => ({ x: c.x, z: c.z, r: 1.1 })))
    traffic.step(undefined, { x: g.x, z: g.z })
    if (i % 6) continue
    const walls = new Town({ blocks: [], bounds: town.bounds })
    walls.movers = r.walls(g.x, g.z, 260)
    for (const c of traffic.cars) {
      if (c.v < 0.2 && r.closing(c.route[0]).some((s) => s > c.s && s - c.s < 14)) waited++
      if (walls.push(c.x, c.z, 0.7)) struck++
    }
  }
  assert.equal(struck, 0)
  assert.ok(waited > 0)
})
test('the ruined terminus takes no more trains', () => {
  const r = fresh()
  run(r, 60)
  r.shut = true
  const inside = () => r.trains.filter((t) => t.route.system === 'cercanias' && Math.hypot(t.coaches[0].x - r.terminus.at[0], t.coaches[0].z - r.terminus.at[1]) < r.terminus.radius - 20)
  const had = new Set(inside().map((t) => t.id))
  run(r, 400)
  assert.ok(inside().every((t) => had.has(t.id)))
  assert.ok(!boardable(r, map.entrances, toComplex(nordFrame, -100, 0), false)?.calls.some((c) => c.route.system === 'cercanias'))
})
test('get on before the station, cross the city and get off at the next stop', () => {
  const r = fresh(), front = toComplex(nordFrame, 41, 0), found = boardable(r, map.entrances, front, true)
  assert.match(found.name, /Estació del Nord/)
  assert.ok(found.calls.some((c) => c.route.system === 'cercanias') && found.calls.some((c) => c.route.system === 'metro'))
  assert.equal(boardable(r, map.entrances, [900, 900], false), undefined)
  const call = found.calls.find((c) => c.route.system === 'metro' && c.stop < c.route.stops.length - 2), ride = board(r, call)
  assert.ok(ride && ride.train.dwell > 0 && ride.arrived(r) === undefined)
  const next = ride.next.name
  assert.equal(next, call.route.stops[call.stop + 1].name)
  ride.leaving = true
  let stop
  for (let t = 0; t < 400 && stop === undefined; t += 0.1) { r.step(0.1); stop = ride.arrived(r) }
  assert.equal(call.route.stops[stop].name, next)
  const exit = Ride.exit(call.route, stop, map.entrances), p = call.route.path.at(call.route.stops[stop].s)
  assert.ok(Math.hypot(exit[0] - p.x, exit[1] - p.z) < 260)
})
test('a line without more stations carries on to the edge of the map', () => {
  const r = fresh(), route = r.routes.find((l) => l.ref === 'C-1' && l.starts), ride = board(r, { route, stop: 0 })
  assert.ok(ride.bound)
  let stop
  for (let t = 0; t < 400 && stop === undefined; t += 0.1) { r.step(0.1); stop = ride.arrived(r) }
  assert.equal(stop, route.stops.length)
  const out = Ride.exit(route, stop, map.entrances)
  assert.ok(net.nearest(...out, undefined, 260).d < 260)
})
test('every line can be boarded at its first station on the map', () => {
  const r = fresh()
  for (const route of r.routes) if (!(route.ends && route.stops.length === 1)) assert.ok(board(r, { route, stop: 0 }), `${route.system} ${route.ref} to ${route.to}`)
})
test('platforms lie beside surface tracks, portals leave the lanes free', () => {
  const list = platforms(map), on = onRails(map, 1)
  assert.ok(list.length > 30 && list.some((p) => p.ave))
  for (const { ring } of list) assert.ok(ring.filter((p) => on(...p)).length < ring.length / 2)
  const r = new Railway(map), lane = (x, z) => [...net.around(x, z, 6)].some((l) => l.path.near(x, z).d < 4.4), holes = portals(r.routes, lane)
  assert.ok(holes.length >= 5 && holes.length <= 7, String(holes.length))
  const solid = new Town({ blocks: holes.flatMap((h) => h.blocks), bounds: town.bounds })
  for (const h of holes) for (const l of net.around(h.x, h.z, 60)) for (let s = 0; s < l.path.length; s += 2) { const p = l.path.at(s); assert.ok(!solid.push(p.x, p.z, 1)) }
})
