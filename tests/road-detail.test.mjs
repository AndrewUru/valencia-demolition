import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { contains, pointDistance } from '../src/geo/projection.ts'
import { detailFrom, roadsFrom } from '../src/geo/roads.ts'
import { Network } from '../src/traffic/network.ts'
import { RoadDetail } from '../src/view/road-detail.ts'
import { city } from './support/city.mjs'

const link = (id, from, to, line, lanes = 2, rank = 1) => ({ id, from, to, line, lanes, rank, both: true, speed: 10, next: [], name: 'Test' })
const pairs = (list) => [...list, ...list.map((l, i) => ({ ...l, id: list.length + i, from: l.to, to: l.from, line: [...l.line].reverse() }))]
const map = (links, blocks = []) => ({ source: 'test', license: '', bounds: { x0: -200, x1: 200, z0: -200, z1: 200 }, blocks, trees: [], grounds: [], streets: links.map((l) => ({ width: l.lanes * 3.3 + 1, walk: false, line: l.line })) })
const junction = [link(0, 0, 1, [[-80, 0], [0, 0]]), link(1, 1, 2, [[0, 0], [80, 0]]), link(2, 1, 3, [[0, 0], [0, 80]])]

test('street detail gives a T junction three crossings, raised kerbs and no duplicate sidewalks for reverse links', () => {
  const city = map(junction), one = new RoadDetail(city, new Network(junction), [0, 0], 200)
  const two = new RoadDetail(city, new Network(pairs(junction)), [0, 0], 200)
  assert.equal(one.counts.crossings, 3)
  assert.equal(one.counts.sidewalks, two.counts.sidewalks)
  assert.equal(one.counts.parking, two.counts.parking)
  assert.ok(one.counts.parking > 0)
  let vertical = 0, raised = 0
  for (const mesh of one.group.children) {
    const p = mesh.geometry.getAttribute('position'), n = mesh.geometry.getAttribute('normal'), surface = mesh.geometry.getAttribute('surface')
    assert.ok(Array.from(p.array).every(Number.isFinite))
    for (let i = 0; i < p.count; i += 3) {
      const a = new T.Vector3().fromBufferAttribute(p, i), b = new T.Vector3().fromBufferAttribute(p, i + 1), c = new T.Vector3().fromBufferAttribute(p, i + 2)
      assert.ok(b.sub(a).cross(c.sub(a)).dot(new T.Vector3().fromBufferAttribute(n, i)) > 1e-8, 'non-degenerate, outward-facing triangles')
      if (Math.abs(n.getY(i)) < .1) vertical++
      if (n.getY(i) > .9 && p.getY(i) > .09) {
        raised++
        for (let k = 0; k < 3; k++) {
          const point = [p.getX(i + k), p.getZ(i + k)]
          assert.ok(city.streets.every((s) => pointDistance(point, s.line[0], s.line[1]) > s.width / 2 + .1), 'sidewalk stays outside every carriageway')
        }
      }
      assert.equal(surface.getX(i), surface.getX(i + 1))
    }
  }
  assert.ok(vertical > 0 && raised > 0)
  one.update(0, 0); assert.ok(one.group.children.some((m) => m.visible))
  one.update(3000, 3000); assert.ok(one.group.children.every((m) => !m.visible))
  one.dispose(); two.dispose()
  assert.equal(one.group.children.length, 0)
})

test('estimated sidewalks and parking leave building footprints clear', () => {
  const links = [link(0, 0, 1, [[-80, 0], [80, 0]])]
  const block = { seed: 1, height: 12, ring: [[10, 5], [50, 5], [50, 15], [10, 15]] }
  const closed = [...block.ring, block.ring[0]], view = new RoadDetail(map(links, [block]), new Network(links), [0, 0], 200)
  for (const mesh of view.group.children) {
    const p = mesh.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) assert.ok(!contains(closed, [p.getX(i), p.getZ(i)]))
  }
  view.dispose()
})

test('wide roads get separate cycle tracks, local roads get parking, and the pilot stays in scope', () => {
  const wide = [link(0, 0, 1, [[-80, 0], [80, 0]], 4, 3)]
  const view = new RoadDetail(map(wide), new Network(wide), [0, 0], 200)
  assert.ok(view.counts.cycle > 10)
  assert.equal(view.counts.parking, 0)
  for (const mesh of view.group.children) {
    const p = mesh.geometry.getAttribute('position'), color = mesh.geometry.getAttribute('color')
    for (let i = 0; i < p.count; i++) {
      // The red cycle surface must sit entirely outside the motor carriageway.
      if (color.getX(i) > color.getY(i) * 1.5) assert.ok(Math.abs(p.getZ(i)) > 7.1)
    }
  }
  const outside = new RoadDetail(map(wide), new Network(wide), [1000, 1000], 200)
  assert.equal(outside.group.children.length, 0)
  view.dispose(); outside.dispose()
})

test('real Serrans scenery remains within the pilot area and its geometry budget', () => {
  const source = readFileSync(new URL('../src/geo/roads.json', import.meta.url), 'utf8')
  const net = new Network(roadsFrom(source)).learn(detailFrom(source)), view = new RoadDetail(city, net)
  assert.ok(view.counts.crossings > 20 && view.counts.parking > 20 && view.counts.cycle > 0)
  assert.ok(view.group.children.length < 45, 'one mesh per local cell, not one per feature')
  let triangles = 0
  for (const mesh of view.group.children) {
    const p = mesh.geometry.getAttribute('position')
    triangles += p.count / 3
    for (let i = 0; i < p.count; i++) assert.ok(Math.hypot(p.getX(i) + 3085, p.getZ(i) + 650) < 680)
  }
  assert.ok(triangles < 55000, `${triangles} triangles exceeds the street-detail budget`)
  view.dispose()
})
