import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { CityView } from '../src/view/city.ts'
import { layout, pieces } from '../src/view/layout.ts'
import { SIZES } from '../src/traffic/traffic.ts'
import { Town } from '../src/physics/town.ts'
import { Occlusion } from '../src/view/occlusion.ts'
import { city } from './support/city.mjs'

// The rest paints its textures on a canvas, which here does nothing.
const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
globalThis.document = { createElement: () => ({ getContext: () => pen }) }
const { BalconiesView } = await import('../src/view/balconies.ts'), { bodywork } = await import('../src/view/cars.ts'), { Kit, matt } = await import('../src/view/kit.ts')

const ring = [[0, 0], [30, 0], [30, 20], [0, 20]]
/** A block of old houses with balconies. */
const old = () => { for (let seed = 1; ; seed++) { const b = { height: 17, seed, ring }; if (layout(b).balcony) return b } }
const [X, Z] = PLACEMENTS.find((p) => p.id === 'ajuntament').origin

test('balconies hang outside the walls, over the ground floor and under the roof', () => {
  const b = old(), l = layout(b), all = pieces(b, () => true)
  assert.ok(all.balcony.length > 12)
  for (const p of all.balcony) {
    assert.ok(p.y >= l.ground && p.y < b.height - 2)
    const onWall = Math.min(Math.abs(p.x), Math.abs(p.x - 30), Math.abs(p.z), Math.abs(p.z - 20)) < 1e-6
    assert.ok(onWall && p.x > -0.01 && p.x < 30.01 && p.z > -0.01 && p.z < 20.01)
    // Where the model comes out to, half a metre from the wall.
    const out = [p.x + Math.sin(p.yaw + Math.PI) * 0.5, p.z + Math.cos(p.yaw + Math.PI) * 0.5]
    assert.ok(out[0] < -0.4 || out[0] > 30.4 || out[1] < -0.4 || out[1] > 20.4, out.join())
  }
  assert.equal(all.ledge.length, 8)
})
test('party walls stay bare', () => {
  const all = pieces(old(), (x) => x > 30)
  assert.ok(all.balcony.length > 0 && all.balcony.every((p) => p.x > 29.9))
})
test('relief follows the player, stays within its limits and goes away with the lowest quality', () => {
  const view = new BalconiesView(city.blocks, () => true)
  const count = () => view.group.children.reduce((n, m) => n + m.count, 0)
  view.update(X, Z, 65)
  const some = count()
  view.update(X, Z, 120)
  assert.ok(some > 100 && count() > some)
  for (const m of view.group.children) assert.ok(m.count <= m.instanceMatrix.count)
  view.update(X, Z, 0)
  assert.equal(count(), 0)
})
test('each tree has one crown, with leaves nearby and simple beyond, and none once felled', () => {
  const view = new CityView(city)
  view.update(X, Z, true)
  const hidden = () => {
    let n = 0
    const m = new T.Matrix4()
    view.group.traverse((o) => { if (o.isInstancedMesh && o.material.vertexColors === false && o.instanceColor) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); n += Number(m.elements[5] === 0) } })
    return n
  }
  assert.equal(hidden(), 0)
  view.foliage(X, Z, 110)
  const near = view.leaves.count
  assert.ok(near > 5, String(near))
  assert.equal(hidden(), near)
  const tree = city.trees.map((p) => [Math.hypot(p[0] - X, p[1] - Z), p]).sort((a, b) => a[0] - b[0])[0][1]
  assert.ok(view.fell(...tree, 0.5))
  view.foliage(X, Z, 110)
  assert.equal(view.leaves.count, near - 1)
  view.foliage(X, Z, 0)
  assert.equal(view.leaves.count, 0)
  assert.equal(hidden(), 1, 'only the one felled')
})
test('car bodies are closed, finite and no larger than what the traffic takes them for', () => {
  for (const kind of ['compact', 'saloon', 'suv', 'taxi', 'van', 'police']) {
    const kit = new Kit(matt), g = new T.Group()
    bodywork(kit, kind, 0xffffff)
    kit.build(g)
    const box = new T.Box3().setFromObject(g), size = box.getSize(new T.Vector3())
    assert.ok(size.x < SIZES[kind].length + 0.12 && size.x > SIZES[kind].length - 0.1, `${kind} ${size.x}`)
    assert.ok(size.z < SIZES[kind].width + 0.5 && size.y > 1 && box.min.y > -0.1, `${kind} ${size.z} ${size.y} ${box.min.y}`)
  }
})

test('what the houses hide is left out, and comes back as soon as it can be seen', () => {
  const town = new Town({ blocks: city.blocks, bounds: city.bounds }), hidden = new Occlusion((a, d, m) => town.ray(a, d, m)), thing = new T.Object3D()
  const box = new T.Box3(new T.Vector3(X - 40, 0, Z - 40), new T.Vector3(X + 40, 40, Z + 40))
  hidden.add([thing], box, () => 1200)
  // A narrow street of Russafa, then the square itself, then from the air, and at last too far away.
  for (const [x, y, z, seen] of [[-1797, 3, 455, false], [X + 60, 3, Z, true], [-1797, 3, 455, false], [-1797, 260, 455, true], [X + 3000, 400, Z, false]]) {
    hidden.update(new T.Vector3(x, y, z), true)
    assert.equal(thing.visible, seen, [x, y, z].join())
  }
  // It takes two looks to hide it.
  hidden.update(new T.Vector3(X, 3, Z)); assert.ok(thing.visible)
  hidden.update(new T.Vector3(-1797, 3, 455)); assert.ok(thing.visible)
  hidden.update(new T.Vector3(-1797, 3, 455)); assert.ok(!thing.visible)
})
