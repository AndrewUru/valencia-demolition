import test from 'node:test'
import assert from 'node:assert/strict'
import { CAR_START } from '../src/mission/spots.ts'
import { isTurn } from '../src/traffic/network.ts'
import { Signals } from '../src/traffic/signals.ts'
import { discs, SIZES, touch, Traffic } from '../src/traffic/traffic.ts'
import { net, overlap } from './support/traffic.mjs'

const HERE = { x: CAR_START[0], z: CAR_START[1] }
const lit = (amount, seed) => { const t = new Traffic(net, amount, undefined, seed); t.signals = new Signals(net); return t }

test('streets that cross never have green at the same time, and everybody gets a turn', () => {
  const s = new Signals(net), plans = new Map()
  assert.ok(s.approaches.length > 200, String(s.approaches.length))
  for (const a of s.approaches) plans.set(a.plan, [...(plans.get(a.plan) ?? []), a])
  const green = new Set()
  for (let i = 0; i < 400; i++) {
    s.step(0.1)
    for (const list of plans.values()) {
      const open = list.filter((a) => s.colour(a) !== 'red')
      assert.ok(new Set(open.map((a) => a.second)).size < 2)
      for (const a of open) green.add(a)
    }
  }
  assert.equal(green.size, s.approaches.length)
  for (const list of plans.values()) assert.equal(new Set(list.map((a) => a.second)).size, 2)
})

test('cars wait at the red light, go on with the green one, and the streets keep moving', () => {
  const traffic = lit(40, 11), before = new Map()
  traffic.fill(HERE.x, HERE.z)
  let entered = 0, late = 0, held = 0, speed = 0, n = 0
  for (let i = 0; i < 60 * 240; i++) {
    const booked = new Set(traffic.cars.flatMap((c) => c.claims.map((t) => c.id + ':' + t.id)))
    const colour = (l) => traffic.signals.light(l)
    traffic.step(undefined, HERE)
    for (const c of traffic.cars) {
      const now = c.route[0], was = before.get(c.id)
      if (isTurn(now) && was && was !== now && colour(now.from)) entered++
      // The way through is only granted with green.
      for (const t of c.claims) if (!booked.has(c.id + ':' + t.id) && colour(t.from) && colour(t.from) !== 'green') late++
      before.set(c.id, now)
      if (!isTurn(now) && colour(now) === 'red' && c.v < 0.2) held++
      if (i % 12 === 0) { speed += c.v; n++; for (const o of traffic.cars) if (o.id > c.id) assert.ok(!overlap(c, o), `${i / 60} s: ${c.x | 0}, ${c.z | 0}`) }
    }
  }
  assert.ok(entered > 40, String(entered))
  assert.ok(held > 600, String(held))
  assert.ok(late <= entered * 0.02, `${late} of ${entered}`)
  assert.ok((speed / n) * 3.6 > 12, String((speed / n) * 3.6))
})

test('there is a mix of vehicles, and long ones keep to wide streets', () => {
  const kinds = new Set()
  for (const seed of [1, 2, 3, 4, 5]) {
    const traffic = new Traffic(net, 60, undefined, seed)
    traffic.fill(HERE.x, HERE.z)
    for (const c of traffic.cars) { kinds.add(c.kind); if (c.kind === 'bus') assert.ok(c.route[0].link.rank >= 3) }
  }
  assert.ok(kinds.size >= Object.keys(SIZES).length - 1, [...kinds].join())
  assert.equal(Object.values(SIZES).reduce((n, s) => n + s.share, 0), 100)
})

test('a car leaves a slow one behind after using the indicator', () => {
  const lane = net.lanes.find((l) => l.path.length > 190 && l.beside.length && l.link.rank === 4 && !l.over.length && !l.beside.some((b) => b.over.length))
  const traffic = new Traffic(net, 2, undefined, 4), at = lane.path.at(60)
  while (traffic.cars.length < 2) traffic.fill(at.x, at.z)
  const [slow, fast] = traffic.cars
  Object.assign(slow, { kind: 'truck', length: 6.6, half: 1.1, route: [lane], s: 42, v: 4, pace: 0.25, last: undefined })
  Object.assign(fast, { kind: 'compact', length: 4, half: 0.88, route: [lane], s: 14, v: 10, pace: 1, last: undefined })
  let warned = 0, past = false
  for (let i = 0; i < 60 * 14 && !past; i++) {
    traffic.step(undefined)
    if (fast.signal && fast.route[0] === lane) warned++
    assert.ok(!overlap(slow, fast), String(i / 60))
    past = fast.route[0] !== lane && !isTurn(fast.route[0]) && fast.s > slow.s + 8
  }
  assert.ok(warned > 45, String(warned))
  assert.ok(past)
})

test('blows leave a dent where they land, and heavy vehicles hardly move', () => {
  const moved = {}
  for (const kind of ['compact', 'bus']) {
    const traffic = new Traffic(net, 1), { length, width } = SIZES[kind]
    while (!traffic.cars.length) traffic.fill(HERE.x, HERE.z)
    const c = traffic.cars[0], v = 12
    Object.assign(c, { kind, length, half: width / 2, v: 0 })
    // Head on, from just in front of the bumper.
    traffic.step()
    const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), x = c.x + fx * (length / 2 + 0.7), z = c.z + fz * (length / 2 + 0.7)
    traffic.step({ x, z, vx: -fx * v, vz: -fz * v, radius: 0.95, heavy: false, circles: [[x, z]] })
    assert.ok(c.wreck && c.dent && c.damage > 0)
    assert.ok(c.dent.x < -length / 2 + 0.2, 'on the nose')
    moved[kind] = Math.hypot(c.wreck.vx, c.wreck.vz)
  }
  assert.ok(moved.bus < moved.compact / 3, JSON.stringify(moved))
})

test('the circles of every vehicle stay within its outline and cover its length', () => {
  for (const { length, width } of Object.values(SIZES)) {
    const c = { x: 3, z: -2, heading: 0.7, length, half: width / 2 }, list = discs(c)
    for (const d of list) assert.ok(touch(c, d.x, d.z, 0.01))
    const run = Math.hypot(list[0].x - list.at(-1).x, list[0].z - list.at(-1).z) + 2 * list[0].r
    assert.ok(Math.abs(run - length) < 0.01)
  }
})
