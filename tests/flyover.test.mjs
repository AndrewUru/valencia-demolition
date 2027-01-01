import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import { railFrom } from '../src/geo/rail.ts'
import { toLocal } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { giorgetaStart } from '../src/mission/spots.ts'
import { World } from '../src/mission/world.ts'
import { Railway } from '../src/rail/railway.ts'
import { Path } from '../src/traffic/network.ts'
import { Signals } from '../src/traffic/signals.ts'
import { Traffic } from '../src/traffic/traffic.ts'
import { FlyoverView } from '../src/view/flyover.ts'
import { sunk } from './support/city.mjs'
import { close, follow, net, town } from './support/traffic.mjs'

await R.init()
const b = net.bridge, nord = PLACEMENTS.find(p => p.id === 'nord')
const laneOf = l => net.of[l.id].at(-1)
const along = way => new Path(way.flatMap((l, i) => {
  const lane = laneOf(l), turn = lane.out.find(t => t.to.link === way[i + 1])
  return [...lane.path.points, ...(turn?.path.points.slice(1, -1) ?? [])]
}))

test('the viaduct follows both carriageways and ten consecutive links without a gap in grade', () => {
  assert.equal(net.links.filter(l => l.bridge).length, 10)
  assert.ok(b.profile.steepest < 0.05)
  assert.equal(b.end - b.start, 620)
  for (const way of b.ways) {
    const route = net.route({ link: way[0].id, s: 0 }, { link: way.at(-1).id, s: net.middles[way.at(-1).id].length })
    assert.deepEqual(route.links, way.map(l => l.id))
    for (const l of way) for (const lane of net.of[l.id]) {
      for (const t of [lane, ...lane.out]) {
        let last
        for (let s = 0; s <= t.path.length; s += 0.5) {
          const { x, z } = t.path.at(s), y = t.level(x, z)
          assert.ok(last === undefined || Math.abs(y - last) < 0.055)
          assert.ok(Math.abs(town.height(x, z, y + 0.3) - y) < 0.01)
          assert.equal(town.push(x, z, 0.9, y + 0.5), undefined)
          last = y
        }
      }
    }
  }
})

test('the two menu shortcuts drive from ramp to ramp, visible to traffic at the correct height', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.equal(giorgetaStart(net, 'unknown'), undefined)
  const world = new World(town, 0, [nord])
  try {
    world.swap('car')
    for (const [i, toward] of ['peris', 'giorgeta'].entries()) {
      assert.ok(page.includes(`?mission=nord&amp;vehicle=car&amp;giorgeta=${toward}`))
      const p = giorgetaStart(net, toward), path = along(b.ways[i])
      world.sim.place(...toLocal(nord, p.x, p.z), Math.atan2(p.dz, -p.dx) - nord.yaw)
      let y = world.sim.arsenal.y = b.level(p.x, p.z), reached = false
      assert.ok(y < 0.3)
      const done = follow(world, path, 60 * 80, 14, d => {
        assert.ok(Math.abs(y - d.y) < 0.06, `${y} -> ${d.y}`)
        y = d.y
        assert.ok(Math.abs(world.body.y - y) < 0.06)
        if (!reached && y > 8.3) {
          assert.equal(world.swap('excavator'), false)
          assert.equal(world.swap('crane'), false)
          reached = true
        }
      })
      assert.ok(done && reached && y < 0.08, `${toward} at ${JSON.stringify(world.driver)}`)
    }
  } finally { close(world) }
})

test('surface traffic cannot reserve the elevated turns or snap to them for directions', () => {
  const separated = net.turns.filter(t => t.candidates.length > t.crosses.length)
  assert.ok(separated.some(t => !t.from.link.bridge) && separated.some(t => t.from.link.bridge))
  for (const t of separated) {
    const { x, z } = t.path.at(t.path.length / 2)
    assert.equal(net.links[net.nearest(x, z, undefined, 60, 8.4).link].bridge, b)
    assert.equal(net.links[net.nearest(x, z).link].bridge, undefined)
    for (const o of t.candidates.filter(o => !t.crosses.includes(o))) {
      assert.ok(!!t.from.link.bridge !== !!o.from.link.bridge)
      assert.ok(!o.crosses.includes(t))
    }
  }
})

test('solid ramps, parapets, median, supports and open spans agree with the camera and rays', () => {
  const [x, z] = b.place(370, 4), y = b.level(x, z)
  assert.equal(town.height(x, z), y)
  assert.equal(town.height(x, z, 2), 0)
  assert.equal(b.roof(x, z, y + 1), undefined)
  assert.equal(b.roof(x, z, 1), y - b.slab)
  assert.equal(town.push(x, z, 1), undefined)
  assert.ok(town.push(...b.place(350), 0.9))
  assert.ok(town.push(...b.place(370, 0.1), 0.9, y + 0.5))
  assert.ok(town.push(...b.place(370, 8.7), 0.9, y + 0.5))
  assert.ok(town.push(...b.place(90, b.half(90) + 0.2), 0.9))
  for (const [h, dir, hit] of [[1, 1, y - b.slab - 1], [15, -1, 15 - y]]) {
    const d = town.ray({ x, z, y: h }, { x: 0, z: 0, y: dir }, 25)
    assert.ok(Math.abs(d - hit) < 0.01, String(d))
  }
})

test('the railway remains open beneath the bridge and never closes the elevated lanes', () => {
  const map = railFrom(readFileSync(new URL('../src/geo/rail.json', import.meta.url), 'utf8')), r = new Railway(map)
  const tracks = map.tracks.filter(t => t.level === 0 && t.kind === 'rail').map(t => new Path(t.line))
  for (const s of b.piers) for (const p of tracks) assert.ok(p.near(...b.place(s)).d > 4)
  for (const way of b.ways) {
    let count = 0
    for (const l of way) for (const lane of net.of[l.id]) {
      assert.equal(r.crossings(lane).length, 0)
      count += r.crossings({ path: lane.path, level: () => 0 }).length
    }
    assert.ok(count > 0)
  }
})

test('traffic goes both ways without stopping for the junction below or cutting into the slip road', () => {
  const flow = new Traffic(net, 0)
  flow.signals = new Signals(net)
  const cars = b.ways.map(way => flow.make('compact', laneOf(way[0]), 8))
  flow.cars.push(...cars)
  const crossed = new Set(), finished = new Set()
  for (let i = 0; i < 60 * 105 && finished.size < cars.length; i++) {
    flow.step()
    for (const c of cars) {
      if (c.y > 8) crossed.add(c)
      if (crossed.has(c) && c.y < 0.05) finished.add(c)
    }
  }
  assert.equal(finished.size, 2)
  for (const t of net.turns) {
    if (t.from.link.bridge || t.to.link.bridge) continue
    const p = t.path.at(0)
    if (!b.locate(p.x, p.z, 7)) continue
    for (let s = 0; s < t.path.length; s += 0.25) {
      const { x, z } = t.path.at(s)
      assert.equal(b.push(x, z, 0.95, 0), undefined)
    }
  }
})

test('wrecks and blasts stay on their own floor', () => {
  const traffic = new Traffic(net, 0), lane = laneOf(b.ways[0][1])
  traffic.floor = (x, z, from) => town.height(x, z, from)
  const c = traffic.make('compact', lane, lane.path.length / 2)
  traffic.cars.push(c)
  assert.ok(c.y > 8)
  traffic.blast(c.x + 1, c.z, 8, 3, 0)
  assert.ok(!c.wreck)
  traffic.blast(c.x + 1, c.z, 8, 3, c.y)
  assert.ok(c.wreck)
  traffic.settle(c)
  assert.ok(c.y > 8)
})

test('the city keeps the lower streets, with one continuous deck and batched fittings', () => {
  const lifted = b.lift(sunk)
  assert.equal(sunk.streets.length - lifted.streets.length, 8)
  const v = new FlyoverView(b)
  v.update(...b.place(330), 1, true)
  let calls = 0
  v.group.traverseVisible(o => {
    if (!o.isMesh) return
    calls++
    assert.ok(o.geometry.getAttribute('position').array.every(Number.isFinite))
    if (o.isInstancedMesh) assert.ok(o.instanceMatrix.array.every(Number.isFinite))
  })
  assert.ok(calls > 3 && calls < 12)
  v.update(0, 0, 0, false)
  assert.equal(v.group.visible, false)
})
