import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { piers, SLAB, spans } from '../src/geo/river.ts'
import { toLocal } from '../src/mission/frame.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { World } from '../src/mission/world.ts'
import { idle } from '../src/physics/arsenal.ts'
import { Town } from '../src/physics/town.ts'
import { riverScene } from '../src/view/river.ts'
import { city, river, sunk, terrain } from './support/city.mjs'
import { net } from './support/traffic.mjs'

await R.init()
const town = new Town(terrain), serrans = PLACEMENTS.find((p) => p.id === 'serrans'), { landing, run, wide, ramps, bridges } = river.map
const using = (work) => {
  const world = new World(town, 0, [serrans])
  try { work(world) } finally { world.sims.forEach((s) => s.dispose()) }
}
const put = (world, x, z, dir, y = 0) => {
  const [u, v] = toLocal(serrans, x, z)
  world.sim.arsenal.y = y
  world.sim.place(u, v, Math.atan2(dir[1], -dir[0]) - serrans.yaw)
}
const go = (world, input, steps, each = () => {}) => {
  for (let i = 0; i < steps; i++) { world.sim.step(undefined, undefined, { ...idle, ...input }); each(world.driver) }
  return world.driver
}
const on = (r, s, w) => [r.at[0] + r.along[0] * s + r.in[0] * w, r.at[1] + r.along[1] * s + r.in[1] * w]
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
/** Hold a direction of the map, as a player would with the keys. */
const follow = (world, dir, steps, fast = 9, each = () => {}) => {
  for (let i = 0; i < steps; i++) {
    const d = world.driver, error = wrap(Math.atan2(dir[1], -dir[0]) - d.heading)
    world.sim.step(undefined, undefined, { ...idle, throttle: world.sim.arsenal.speed < fast ? 1 : 0, steer: Math.max(-1, Math.min(1, error * 3)) })
    each(world.driver)
  }
  return world.driver
}

test('streets, traffic lanes and landmarks stay level; only the garden lies below', () => {
  let points = 0
  for (const lanes of net.of) for (const { path } of lanes) for (let s = 0; s <= path.length; s += 4) {
    const { x, z } = path.at(s)
    assert.equal(river.height(x, z, 0), 0, `${x},${z}`)
    points++
  }
  assert.ok(points > 1000)
  for (const p of PLACEMENTS) assert.equal(river.height(...p.origin), 0, p.id)
  assert.ok(river.map.outline.length > 100)
  assert.equal(river.height(-3200, -780), -river.depth)
})

test('every bridge crosses at street level with room below for the tallest ground machine', () => {
  const all = spans(river)
  assert.equal(all.length, bridges.length)
  for (const { from, to, bridge } of all) {
    const m = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    assert.equal(river.height(...m, 0), 0, bridge.name)
    assert.ok(river.ground(...m) < -3.5 && -SLAB - river.ground(...m) > 2.8, bridge.name)
  }
  const arches = (name) => all.find((s) => s.bridge.name === name).piers.length + 1
  assert.deepEqual(['Pont dels Serrans', 'Pont de la Trinitat', 'Pont del Real', 'Pont de la Mar', 'Pont de Sant Josep'].map(arches), [9, 10, 10, 10, 13])
})

test('the car goes down a ramp and comes back up without a jump', () => using((world) => {
  world.swap('car')
  const r = ramps[0]
  put(world, ...on(r, 3, wide / 2), r.along)
  let y = world.driver.y
  const smooth = (d) => { assert.ok(Math.abs(d.y - y) < 0.12, `${y} ${d.y}`); y = d.y }
  const low = follow(world, r.along, 60 * 12, 8, smooth)
  assert.ok(low.y < -4.9, JSON.stringify(low))
  assert.equal(world.body, undefined, 'the traffic above does not see it')
  for (const tool of ['crane', 'excavator']) assert.equal(world.swap(tool), false)
  assert.equal(world.sim.tool, 'car')
  assert.equal(world.swap('tank'), true)
  assert.ok(world.driver.y < -4.9)
  world.swap('car')
  const back = [-r.along[0], -r.along[1]]
  put(world, ...on(r, landing + run + 5, wide / 2), back, -5)
  y = world.driver.y
  assert.ok(y < -4.9)
  let top = -9
  follow(world, back, 60 * 12, 8, (d) => { smooth(d); top = Math.max(top, d.y) })
  assert.ok(top > -0.05, String(top))
}))

test('all the ramps join the street to the bed', () => {
  for (const r of ramps) {
    assert.equal(town.push(...on(r, landing / 2, wide / 2), 0.95, 0.5), undefined)
    assert.equal(river.height(...on(r, landing / 2, -3)), 0)
    assert.ok(Math.abs(river.height(...on(r, landing + run / 2, wide / 2)) + river.depth / 2) < 0.05)
    assert.equal(river.height(...on(r, landing + run + 2, wide / 2)), -river.depth)
  }
})

test('parapets hold machines on the streets and the bridges', () => using((world) => {
  const edges = [...river.banks.filter((e) => !e.open), ...river.rails]
  assert.ok(edges.length > 300)
  let tried = 0
  for (const tool of ['car', 'tank']) {
    world.swap(tool)
    for (let i = 3; i < edges.length; i += 37) {
      const { a, b, n } = edges[i]
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.4) continue
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], from = [m[0] + n[0] * 5, m[1] + n[1] * 5]
      if (river.height(...from, 0) < 0 || town.push(...from, 2.6, 0.5)) continue
      put(world, ...from, [-n[0], -n[1]])
      go(world, { throttle: 1, boost: true }, 120, (d) => assert.ok(d.y > -0.01, `${tool} ${m}`))
      tried++
    }
  }
  assert.ok(tried > 15, String(tried))
}))

test('walls hold machines in the bed, and they pass below the bridges', () => using((world) => {
  world.swap('car')
  const span = spans(river).find((s) => s.bridge.name === "Pont de l'Àngel Custodi"), l = Math.hypot(span.to[0] - span.from[0], span.to[1] - span.from[1])
  const u = [(span.to[0] - span.from[0]) / l, (span.to[1] - span.from[1]) / l], v = [-u[1], u[0]], mid = span.piers.length ? span.piers[0] + l / (span.piers.length + 1) / 2 : l / 2
  const at = (e) => [span.from[0] + u[0] * mid + v[0] * e, span.from[1] + u[1] * mid + v[1] * e]
  const reach = span.half + 8
  put(world, ...at(-reach), v, -5)
  let under = false
  const end = follow(world, v, 60 * 9, 12, (d) => { assert.ok(d.y < -4); under ||= river.onDeck(d.x, d.z) })
  assert.ok(under)
  assert.ok((end.x - at(0)[0]) * v[0] + (end.z - at(0)[1]) * v[1] > span.half, JSON.stringify(end))
  world.swap('tank')
  let tried = 0
  for (let i = 5; i < river.banks.length; i += 41) {
    const { a, b, n } = river.banks[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], from = [m[0] - n[0] * 6, m[1] - n[1] * 6]
    if (river.ground(...from) > -4.9) continue
    put(world, ...from, n, -5)
    go(world, { throttle: 1, boost: true }, 90, (d) => assert.ok(river.inside(d.x, d.z) && d.y < -3, String(m)))
    tried++
  }
  assert.ok(tried > 5)
}))

test('rays meet the bed, the walls, the decks from both sides and the piers', () => {
  const down = { x: 0, y: -1, z: 0 }, up = { x: 0, y: 1, z: 0 }, near = (a, b) => assert.ok(Math.abs(a - b) < 0.05, `${a} ${b}`)
  near(town.ray({ x: -3200, y: 10, z: -780 }, down, 50), 15)
  const s = spans(river).find((q) => q.bridge.name === 'Pont dels Serrans'), l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1])
  const on = (d) => [s.from[0] + ((s.to[0] - s.from[0]) * d) / l, s.from[1] + ((s.to[1] - s.from[1]) * d) / l], [x, z] = on(s.piers[3] + l / 18)
  near(town.ray({ x, y: 10, z }, down, 50), 10)
  near(town.ray({ x, y: -4, z }, up, 50), 4 - SLAB)
  const [px, pz] = on(s.piers[3]), dir = { x: (px - x) / Math.hypot(px - x, pz - z), y: 0, z: (pz - z) / Math.hypot(px - x, pz - z) }
  near(town.ray({ x, y: -3, z }, dir, 50), l / 18 - s.thick / 2)
  assert.ok(town.ray({ x: -3200, y: -3, z: -780 }, { x: 0, y: 0, z: 1 }, 400) < 250)
})

test('what stood in the garden goes down with it and nothing blocks the bridges', () => {
  const low = sunk.blocks.filter((b) => b.base)
  assert.ok(low.length > 10)
  assert.equal(sunk.blocks.length, city.blocks.length)
  for (const b of low) assert.ok(b.base >= -river.depth && b.height - b.base <= 4)
  for (const { ring, base, height } of piers(river)) {
    assert.ok(height < 0 && base < height)
    // Along their middle, whatever the angle at which the bridge meets the river.
    const ends = [ring[1], ring[4]]
    for (const t of [0.25, 0.5, 0.75]) assert.ok(river.onDeck(...[0, 1].map((k) => ends[0][k] + (ends[1][k] - ends[0][k]) * t)), String(ring[0]))
  }
})

test('walls, vaults and decks are drawn facing outwards and stay below the street unless they are parapets', () => {
  const scene = riverScene(river)
  let faces = 0
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return
    const p = o.geometry.getAttribute('position'), n = o.geometry.getAttribute('normal')
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k])
      const w = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      assert.ok(w.every(Number.isFinite))
      const size = Math.hypot(...w)
      if (size > 0.01) assert.ok((w[0] * n.getX(i) + w[1] * n.getY(i) + w[2] * n.getZ(i)) / size > 0.9, `${o.name} ${a}`)
      faces++
    }
  })
  assert.ok(faces > 5000 && faces < 80000, String(faces))
})
