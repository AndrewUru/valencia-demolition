import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import R from '@dimforge/rapier3d-compat'
import { Profile, apart, tagged } from '../src/geo/profile.ts'
import { SLAB } from '../src/geo/river.ts'
import { carve, Underpasses } from '../src/geo/underpass.ts'
import { railFrom } from '../src/geo/rail.ts'
import { toLocal } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { gransViesStart } from '../src/mission/spots.ts'
import { World } from '../src/mission/world.ts'
import { idle, CRAFTS } from '../src/physics/arsenal.ts'
import { Railway } from '../src/rail/railway.ts'
import { Network, Path } from '../src/traffic/network.ts'
import { Traffic } from '../src/traffic/traffic.ts'
import { UnderpassView, depthOf } from '../src/view/underpass.ts'
import { readFileSync } from 'node:fs'
import { passes, sunk } from './support/city.mjs'
import { net, overlap, town, wrap } from './support/traffic.mjs'

await R.init()
const nord = PLACEMENTS.find((p) => p.id === 'nord'), [west, east] = passes.bores, BASE = 6627
const middle = (b) => (b.map.covered[0] + b.map.covered[1]) / 2
const using = (work) => { const world = new World(town, 0, [nord]); try { return work(world) } finally { world.sims.forEach((s) => s.dispose()) } }
const put = (world, b, s, w = 0, back = false, y = b.profile.y(s)) => {
  const p = b.axis.at(s), [x, z] = b.place(s, w), k = back ? -1 : 1
  world.sim.arsenal.y = y
  world.sim.place(...toLocal(nord, x, z), Math.atan2(p.dz * k, -p.dx * k) - nord.yaw)
}
/** Drive along a line as a player would, some metres ahead at a time. */
const follow = (world, path, steps, fast, each) => {
  for (let i = 0; i < steps; i++) {
    const d = world.driver, s = path.near(d.x, d.z).s
    if (path.length - s < 6) return true
    const q = path.at(Math.min(path.length, s + 9)), error = wrap(Math.atan2(q.z - d.z, d.x - q.x) - d.heading)
    world.sim.step(undefined, undefined, { ...idle, throttle: world.sim.arsenal.speed < fast ? 1 : 0, steer: Math.max(-1, Math.min(1, error * 3)) })
    each(world.driver)
  }
  return false
}

test('profiles join their grades without a jump in level or slope, above or below the streets', () => {
  for (const p of [new Profile([[0, 0], [30, 0], [80, -5], [140, -5], [200, 0]]), new Profile([[0, 0], [60, 6], [90, 6], [170, 0]])]) {
    for (let s = 0; s < p.knots.at(-1)[0]; s += 0.1) {
      assert.ok(Math.abs(p.y(s + 0.1) - p.y(s)) < p.steepest * 0.1 + 1e-6)
      if (s > 0.1 && s < p.knots.at(-1)[0] - 0.2) assert.ok(Math.abs(p.grade(s + 0.1) - p.grade(s)) < 0.02, String(s))
    }
    for (const [s, y] of [p.knots[0], p.knots.at(-1)]) assert.equal(p.y(s), y)
  }
  assert.throws(() => new Profile([[5, 0], [5, 1]]))
})
test('tags of the map are read as they are, and what is missing stays missing', () => {
  assert.deepEqual(tagged({ tunnel: 'yes', maxheight: '4', lanes: '2' }), { tunnel: true, bridge: false, level: -1, incline: undefined, lanes: 2, width: undefined, clearance: 4 })
  assert.deepEqual(tagged({ bridge: 'yes', layer: '1', width: '12.5', incline: 'up' }), { tunnel: false, bridge: true, level: 1, incline: 'up', lanes: undefined, width: 12.5, clearance: undefined })
  assert.equal(tagged({ layer: '-1', incline: '-6%' }).incline, -6)
  assert.equal(tagged({ tunnel: 'building_passage' }).level, 0)
})
test('ramps are continuous, meet the streets and follow the terrain model', () => {
  assert.match(passes.map.source, /OpenStreetMap/); assert.match(passes.map.terrain, /IGN.*CC-BY 4.0 scne.es/)
  for (const b of passes.bores) {
    assert.equal(b.profile.y(0), 0); assert.equal(b.profile.y(b.axis.length), 0)
    assert.ok(b.profile.steepest < 0.08, String(b.profile.steepest))
    let last = 0
    for (let s = 0; s <= b.axis.length; s += 0.5) {
      const [x, z] = b.place(s), y = town.height(x, z, b.profile.y(s) + 1)
      assert.ok(Math.abs(y - last) < 0.05, `${s}: ${last} ${y}`)
      last = y
      if (b.roofed(s)) assert.ok(-SLAB - y > (b.map.limit ?? 4) && -SLAB - y > 4.3, `${s}`)
    }
    const off = b.map.survey.map(([s, y]) => y - b.profile.y(s))
    assert.ok(off.length > 30 && Math.sqrt(off.reduce((n, v) => n + v * v, 0) / off.length) < 0.35 && Math.max(...off.map(Math.abs)) < 0.9)
  }
})
test('the network keeps every earlier stretch as it was and joins the new ones to it', () => {
  const old = net.links.slice(0, BASE).map((l) => [l.name, l.from, l.to, l.lanes, l.both, Math.round(l.speed * 3.6), l.rank, l.next.filter((n) => n < BASE), l.line.map((p) => p.map((v) => Math.round(v * 5)))])
  // Of the network before there were roads below the streets.
  assert.equal(createHash('sha1').update(JSON.stringify(old)).digest('hex'), '59dcbcbad03c9c01a107454bb03e9ec55c218116')
  assert.equal(net.links.length, BASE + passes.bores.length)
  for (const b of passes.bores) {
    const l = net.links[b.map.link]
    assert.equal(l.bore, b)
    assert.ok(l.next.length && net.links.some((o) => o.next.includes(l.id)))
    // Both ends are level with the streets, so are all the junctions.
    for (const lane of net.of[l.id]) for (const s of [0, lane.path.length]) { const p = lane.path.at(s); assert.ok(Math.abs(lane.level(p.x, p.z)) < 0.01) }
  }
  assert.equal(net.links.filter((l) => l.bore).length, passes.bores.length)
})
test('two roads that cross at different levels do not meet, and at the same level they do', () => {
  const link = (id, line, next) => ({ id, name: '', from: id * 2, to: id * 2 + 1, lanes: 1, both: false, speed: 10, rank: 2, line, next })
  const links = () => [link(0, [[-150, 0], [150, 0]], []), link(1, [[0, -90], [0, 90]], [])]
  const flat = new Network(links())
  assert.ok(flat.lanes[0].over.includes(flat.lanes[1]))
  const own = new Underpasses({ source: '', license: '', terrain: '', retrieved: '', passes: [{ id: 'a', name: 'a', bores: [{ link: 0, ways: [], lanes: 1, half: 3, line: [[-150, 0], [150, 0]], knots: [[0, 0], [30, 0], [120, -5.5], [180, -5.5], [270, 0], [300, 0]], covered: [120, 180], survey: [] }] }] })
  const deep = new Network(own.bind(links()))
  assert.equal(deep.lanes[0].over.length + deep.lanes[1].over.length, 0)
  assert.equal(deep.nearest(0, 1).link, 1); assert.equal(deep.nearest(20, 0, undefined, 100, -5.5).link, 0)
  // A car on each, at the same place of the map.
  const traffic = new Traffic(deep, 0), at = (l, s) => traffic.make('compact', deep.lanes[l], s)
  const a = at(0, 148), b = at(1, 90)
  for (const c of [a, b]) traffic.pose(c)
  assert.ok(overlap(a, b) && apart(a.y, b.y))
})
test('both tunnel menu entries start on the correct right lane before the ramp and drive all the way through', () => using((world) => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.equal(gransViesStart(passes, net, null), undefined)
  assert.equal(gransViesStart(passes, net, 'unknown'), undefined)
  world.swap('car')
  for (const [toward, b] of [['germanies', west], ['ramon-y-cajal', east]]) {
    assert.ok(page.includes(`?mission=nord&amp;vehicle=car&amp;grans-vies=${toward}`))
    const p = gransViesStart(passes, net, toward)
    const spot = b.locate(p.x, p.z)
    assert.ok(spot && spot.w > 0 && spot.s < b.dug[0] - 25)
    assert.equal(b.profile.y(spot.s), 0)
    assert.ok(spot.dx * p.dx + spot.dz * p.dz > .99)
    world.sim.arsenal.y = 0
    world.sim.place(...toLocal(nord, p.x, p.z), Math.atan2(p.dz, -p.dx) - nord.yaw)
    const lane = net.of[b.map.link].at(-1).path
    let under = false
    assert.ok(follow(world, lane, 60 * 90, 12, (d) => { if (d.y < -5 && world.below === b) under = true }))
    assert.ok(under && Math.abs(world.driver.y) < .05)
  }
}))
test('the player drives through both ways, down and up again, without a jump and seen by the traffic below', () => using((world) => {
  world.swap('car')
  world.traffic = new Traffic(net, 0)
  for (const b of passes.bores) {
    put(world, b, 30, 1.65)
    let y = world.driver.y, low = 0, roofed = 0
    const lane = net.of[b.map.link].at(-1).path
    assert.ok(follow(world, lane, 60 * 90, 12, (d) => {
      assert.ok(Math.abs(d.y - y) < 0.06, `${y} ${d.y}`); y = d.y; low = Math.min(low, y)
      const at = b.locate(d.x, d.z)
      assert.ok(at, `${d.x} ${d.z}`)
      if (b.roofed(at.s) && y < -5) { roofed++; assert.equal(world.below, b); assert.ok(Math.abs(world.body.y - y) < 0.01) }
    }), 'arrives')
    assert.ok(low < -5.4 && roofed > 200 && Math.abs(y) < 0.05, `${low} ${roofed} ${y}`)
    assert.equal(world.below, undefined)
  }
}))
test('walls hold every ground machine inside, and the parapets keep the others out', () => using((world) => {
  for (const tool of ['car', 'scooter', 'tank', 'turret']) {
    world.swap(tool)
    for (const b of passes.bores) for (const s of [b.walled[0] + 30, middle(b), b.walled[1] - 30]) for (const turn of [-0.7, 0.7]) {
      put(world, b, s)
      world.sim.arsenal.heading += turn
      for (let i = 0; i < 200; i++) {
        world.sim.step(undefined, undefined, { ...idle, throttle: 1, boost: true })
        const d = world.driver, at = b.locate(d.x, d.z, 6)
        if (!at || at.s < b.walled[0] || at.s > b.walled[1]) break
        assert.ok(Math.abs(at.w) <= b.half - Math.min(CRAFTS[tool].radius, b.half - 0.2) + 0.12, `${tool} ${s} ${at.w}`)
        assert.ok(d.y < 0.02 && Math.abs(d.y - b.profile.y(at.s)) < 0.4, `${tool} ${d.y}`)
      }
    }
  }
  // From the street beside each ramp.
  let tried = 0
  for (const tool of ['car', 'tank']) for (const b of passes.bores) for (const [p, q] of [[b.walled[0], b.map.covered[0]], [b.map.covered[1], b.walled[1]]]) for (let s = p + 8; s < q; s += 17) for (const e of [-1, 1]) {
    world.swap(tool)
    const from = b.place(s, e * 9), a = b.axis.at(s)
    if (town.height(...from) !== 0 || town.push(...from, 2.4)) continue
    world.sim.arsenal.y = 0
    world.sim.place(...toLocal(nord, ...from), 0)
    world.sim.arsenal.heading = Math.atan2(-a.dx * e, -a.dz * e) - nord.yaw
    for (let i = 0; i < 100; i++) { world.sim.step(undefined, undefined, { ...idle, throttle: 1 }); assert.ok(world.driver.y > -0.01, `${tool} ${s}`) }
    tried++
  }
  assert.ok(tried > 20, String(tried))
}))
test('the street and the road below are two floors at the same place', () => using((world) => {
  for (const b of passes.bores) for (const s of [b.map.covered[0] + 8, middle(b), b.map.covered[1] - 8]) {
    const [x, z] = b.place(s)
    assert.equal(town.height(x, z), 0)
    assert.ok(Math.abs(town.height(x, z, -3) - b.profile.y(s)) < 1e-6)
    assert.equal(town.push(x, z, 1, 0.5), undefined)
    // Lines of sight end at the roof, the road and the walls.
    const near = (a, v) => assert.ok(Math.abs(a - v) < 0.06, `${a} ${v}`), y = -3, p = b.axis.at(s)
    near(town.ray({ x, y, z }, { x: 0, y: 1, z: 0 }, 50), -SLAB - y); near(town.ray({ x, y, z }, { x: 0, y: -1, z: 0 }, 50), y - b.profile.y(s))
    near(town.ray({ x, y, z }, { x: -p.dz, y: 0, z: p.dx }, 50), b.half); near(town.ray({ x, y: 4, z }, { x: 0, y: -1, z: 0 }, 50), 4)
    // The heavy machines that need a level floor cannot be called there.
    world.swap('car'); put(world, b, s)
    assert.equal(world.swap('crane'), false)
  }
  const s = passes.bores[0].map.covered[0] - 12, [x, z] = west.place(s)
  assert.ok(Math.abs(town.ray({ x, y: 10, z }, { x: 0, y: -1, z: 0 }, 50) - 10 + west.profile.y(s)) < 0.05)
}))
test('traffic runs on both levels at once: through the tunnel, over it and by its side', () => {
  const [x, z] = west.place(middle(west)), traffic = new Traffic(net, 34, (u, v, r, y) => town.push(u, v, r, y + 0.5), 4), before = new Map(), through = new Set(), low = new Set()
  traffic.floor = (u, v, from) => town.height(u, v, from)
  traffic.fill(x, z)
  let both = 0
  for (let i = 0; i < 60 * 240; i++) {
    traffic.step(undefined, { x, z })
    for (const c of traffic.cars) {
      const was = before.get(c.id)
      if (was) assert.ok(Math.hypot(c.x - was.x, c.z - was.z) < 0.4 && Math.abs(c.y - was.y) < 0.05, `${c.y} ${was.y}`)
      before.set(c.id, { x: c.x, z: c.z, y: c.y })
      assert.ok(!c.wreck && c.waiting < 42)
      if (c.y < -5) low.add(c.id)
      else if (c.y === 0 && low.has(c.id)) through.add(c.id)
    }
    if (i % 12) continue
    if (traffic.cars.some((c) => c.y < -4) && traffic.cars.some((c) => c.y === 0)) both++
    traffic.cars.forEach((c, k) => { for (const o of traffic.cars.slice(k + 1)) if (!apart(c.y, o.y)) assert.ok(!overlap(c, o), `${i / 60} s: ${c.x | 0}, ${c.z | 0}`) })
  }
  assert.ok(through.size > 4, `${through.size} come out`)
  assert.ok(both > 300, String(both))
})
test('cars hit each other on the same level only, and explosions stay on theirs', () => {
  const lane = net.of[west.map.link][1], [x, z] = west.place(middle(west), 1.65), p = lane.path.near(x, z), body = (y) => ({ x, z, y, vx: 0, vz: 0, radius: 2, heavy: true, circles: [[x, z]] })
  const make = () => { const t = new Traffic(net, 0, (u, v, r, y) => town.push(u, v, r, y + 0.5), 2); t.floor = (u, v, from) => town.height(u, v, from); const c = t.make('saloon', lane, p.s); t.extend(c); t.pose(c); t.cars.push(c); return [t, c] }
  { const [t, c] = make(); assert.ok(c.y < -5); assert.equal(t.step(body(0)), undefined); assert.ok(!c.wreck); t.blast(x, z, 8, 3, 0); assert.ok(!c.wreck) }
  { const [t, c] = make(); assert.ok(t.step({ ...body(c.y), vx: 9 })); assert.ok(c.wreck) }
  { const [t, c] = make(); t.blast(x + 1, z, 8, 3, -5); assert.ok(c.wreck)
    for (let i = 0; i < 400; i++) t.step()
    const at = west.locate(c.x, c.z); assert.ok(at && c.y < -5 && Math.abs(at.w) < west.half, `${c.y}`) }
  // One coming behind stops before whoever stands in the tunnel (it goes round later), and goes on below whoever stands on top.
  for (const [y, stops] of [[-5.5, true], [0, false]]) {
    const t = new Traffic(net, 0), c = t.make('saloon', net.of[west.map.link][1], p.s - 60); t.pose(c); t.cars.push(c)
    for (let i = 0; i < 60 * 11; i++) t.step(body(y))
    assert.equal(c.route[0] === lane && c.s < p.s - 3, stops)
  }
})
test('trains cross over the road without closing it', () => {
  const rail = new Railway(railFrom(readFileSync(new URL('../src/geo/rail.json', import.meta.url), 'utf8')))
  for (const b of passes.bores) {
    for (const lane of net.of[b.map.link]) assert.equal(rail.crossings(lane).length, 0)
    // Without its level, there would be a crossing.
    const flat = { path: net.of[b.map.link][0].path, level: () => 0 }
    assert.ok(rail.crossings(flat).length > 0)
  }
  // A coach overhead is no wall for a car below.
  const [x, z] = west.place(middle(west)), own = new World(town, 0, [nord])
  town.movers = [{ seed: 0, height: 4, base: 0, ring: [[x - 9, z - 9], [x + 9, z - 9], [x + 9, z + 9], [x - 9, z + 9]] }]
  try { assert.equal(town.push(x, z, 1, -5), undefined); assert.ok(town.push(x, z, 1, 0.5)) } finally { town.movers = []; own.sims.forEach((s) => s.dispose()) }
})
test('routes take the tunnel when it is on the way, and the old ones are still there', () => {
  const start = net.nearest(-2430, 844), goal = net.nearest(-1948, 600), way = net.route(start, goal)
  assert.ok(way.links.includes(west.map.link), way.links.join())
  const back = net.route(net.nearest(-1958, 590, Math.atan2(-1, 0.4)), { link: 5215, s: 20 })
  assert.ok(back.links.includes(east.map.link))
  // On top of it, the closest street is one on the street.
  const [x, z] = west.place(middle(west))
  assert.ok(!net.links[net.nearest(x, z).link].bore)
  assert.ok(net.links[net.nearest(x, z, undefined, 100, -5.5).link].bore)
  assert.ok(new Path(way.points).length > 0)
})
test('the ground, the streets and the trees open over the ramps and nothing hides the inside', () => {
  const drawn = carve(sunk, passes)
  assert.ok(sunk.streets.length <= drawn.streets.length && drawn.trees.length >= sunk.trees.length - 40)
  for (const b of passes.bores) {
    assert.equal(b.holes.length, 2)
    for (const [p, q] of [[b.walled[0], b.map.covered[0]], [b.map.covered[1], b.walled[1]]]) for (let s = p + 1; s < q; s += 3) for (const w of [-2.8, 0, 2.8]) {
      const at = b.place(s, w)
      for (const street of drawn.streets) { if (Math.abs(street.line[0][0] - at[0]) > 900) continue; assert.ok(new Path(street.line).near(...at).d > street.width / 2 - 0.05, `${s} ${w} width ${street.width}`) }
      for (const block of sunk.blocks) if (Math.hypot(block.ring[0][0] - at[0], block.ring[0][1] - at[1]) < 60) assert.ok(town.push(...at, 0.39, b.profile.y(s) + 0.5) === undefined)
    }
  }
  // The holes of both roads do not touch, or the ground could not be cut.
  for (const h of west.holes) for (const p of h) assert.ok(!east.locate(...p, east.half + 0.04) || !east.holes.length || east.locate(...p, 3.24) === undefined, String(p))
})
test('the tunnel is drawn in a few pieces that face inwards, and fades with distance', () => {
  const view = new UnderpassView(passes)
  let triangles = 0, meshes = 0
  view.group.traverse((o) => {
    if (!o.isMesh) return
    meshes++
    triangles += ((o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3) * (o.isInstancedMesh ? o.count : 1)
    for (const v of o.geometry.getAttribute('position').array) assert.ok(Number.isFinite(v))
  })
  assert.ok(meshes < 90 && triangles < 16000, `${meshes} ${triangles}`)
  view.update(...west.place(middle(west)), true)
  assert.ok(view.group.children.some((o) => o.visible))
  view.update(0, 0, true)
  assert.ok(view.group.children.every((o) => !o.visible))
  // The eye gets used to the dark little by little, and to the light sooner.
  const [x, z] = west.place(middle(west)), eye = { x, y: -4, z }
  let k = 0
  for (let i = 0; i < 30; i++) { const next = view.adapt(eye, 1 / 60); assert.ok(next >= k && next - k < 0.05); k = next }
  assert.ok(k < 0.6)
  for (let i = 0; i < 400; i++) k = view.adapt(eye, 1 / 60)
  assert.equal(k, 1); assert.equal(depthOf(west, 0), 0)
  assert.ok(view.adapt({ x, y: 2, z }, 1 / 60) < 1)
})
