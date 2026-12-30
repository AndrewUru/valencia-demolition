import test from 'node:test'
import assert from 'node:assert/strict'
import { roadsFrom } from '../src/geo/roads.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { CAR_START } from '../src/mission/spots.ts'
import { Network, Path } from '../src/traffic/network.ts'
import { passes } from './support/city.mjs'
import { net, source, town } from './support/traffic.mjs'

const HERE = { x: CAR_START[0], z: CAR_START[1] }

test('the network is attributed, has no dead ends', () => {
  assert.match(source, /OpenStreetMap/)
  assert.match(source, /odbl/)
  assert.ok(net.links.length > 6000)
  for (const l of net.lanes) assert.ok(l.out.length, l.link.name)
  const back = net.links.map(() => [])
  for (const l of net.links) for (const n of l.next) back[n].push(l.id)
  const reach = (next) => { const seen = new Set([0]); for (const i of seen) for (const j of next(i)) seen.add(j); return seen.size }
  assert.equal(reach((i) => net.links[i].next), net.links.length)
  assert.equal(reach((i) => back[i]), net.links.length)
})

test('streets lead from the car to every landmark', () => {
  const from = net.nearest(...CAR_START)
  for (const p of PLACEMENTS) {
    const to = net.nearest(...p.origin, undefined, 260), way = net.route(from, to)
    assert.ok(to.d < 200, p.name)
    const last = way.points.at(-1), straight = Math.hypot(p.origin[0] - HERE.x, p.origin[1] - HERE.z)
    assert.ok(Math.abs(Math.hypot(last[0] - p.origin[0], last[1] - p.origin[1]) - to.d) < 1)
    assert.ok(way.length < straight * 2.2 + 1600, `${p.name}: ${way.length | 0} m`)
  }
})

test('the stored stop lines and conflicts are the ones of these streets', () => {
  const fresh = new Network(passes.bind(roadsFrom(source)))
  for (let i = 0; i < net.turns.length; i += 97) {
    const known = net.turns[i].crosses, mine = fresh.turns[i].crosses
    for (const o of mine) assert.ok(known.some((k) => k.id === o.id))
    for (const k of known) assert.ok(mine.some((o) => o.id === k.id) || fresh.turns[k.id - fresh.lanes.length].crosses.includes(fresh.turns[i]))
  }
  for (let i = 0; i < net.lanes.length; i += 97) {
    for (const o of fresh.lanes[i].over) assert.ok(net.lanes[i].over.some((k) => k.id === o.id) && net.lanes[o.id].over.includes(net.lanes[i]))
    assert.equal(net.lanes[i].stop, fresh.lanes[i].stop)
  }
})

test('traffic keeps to the right in two-way streets', () => {
  const two = net.lanes.filter((l) => l.link.both && l.link.lanes > 1)
  assert.ok(two.length > 10)
  for (const l of two) {
    const s = l.path.length / 2, p = l.path.at(s), m = new Path(l.link.line).near(p.x, p.z), q = new Path(l.link.line).at(m.s)
    assert.ok((p.x - q.x) * -q.dz + (p.z - q.z) * q.dx > 0.5, l.link.name)
  }
})

test('lanes and turns keep clear of buildings', () => {
  const blocked = [...net.lanes, ...net.turns].filter((t) => { for (let s = 0; s < t.path.length; s++) { const p = t.path.at(s); if (town.push(p.x, p.z, 0.85, t.level(p.x, p.z) + 0.5)) return true } })
  assert.deepEqual(blocked.map((t) => (t.link ?? t.from.link).name), [])
})
