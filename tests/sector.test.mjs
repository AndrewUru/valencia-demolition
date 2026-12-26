import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { clipRoad, clipRing, simplify } from '../scripts/clip.ts'
import { projection, contains, dist } from '../src/geo/projection.ts'
import { sectorFrom, toNorth, toSite } from '../src/geo/sector.ts'
import { Survey, streetNames } from '../src/geo/survey.ts'
import { aerialView } from '../src/view/aerial.ts'

const raw = readFileSync(new URL('../src/geo/vara.geojson', import.meta.url), 'utf8')
const geo = JSON.parse(raw),
  sector = sectorFrom(raw)
const close = (a, b, eps = 1e-6) => assert.ok(dist(a, b) < eps, JSON.stringify([a, b]))

test('WGS84 to local metres and back, north and crane axes stay aligned', () => {
  const proj = projection(geo.center)
  const [w, s, e, n] = geo.bbox
  close(proj.local([w, n]), [-250, -250], 0.002)
  close(proj.local([e, s]), [250, 250], 0.002)
  for (const p of [
    [0, 0],
    [33.5, -8.2],
    [-250, 250],
    [250, 250],
  ]) {
    close(proj.local(proj.geo(p)), p)
    close(toSite(toNorth(p)), p)
  }
})
test('clip a through road and do not bridge a missing segment', () => {
  assert.deepEqual(
    clipRoad([
      [-520, 6],
      [350, 6],
    ]),
    [
      [
        [-250, 6],
        [250, 6],
      ],
    ],
  )
  assert.deepEqual(
    clipRoad([
      [0, 0],
      [400, 0],
      [400, 50],
      [100, 50],
    ]),
    [
      [
        [0, 0],
        [250, 0],
      ],
      [
        [250, 50],
        [100, 50],
      ],
    ],
  )
  assert.deepEqual(
    clipRoad([
      [260, 0],
      [350, 0],
    ]),
    [],
  )
  assert.deepEqual(
    simplify([
      [0, 0],
      [1, 0.01],
      [2, 0],
      [2, 3],
    ]),
    [
      [0, 0],
      [2, 0],
      [2, 3],
    ],
  )
})
test('clip a polygon enclosing the square, reject zero areas and broken outlines', () => {
  const ring = clipRing([
    [-300, -300],
    [300, -300],
    [300, 300],
    [-300, 300],
    [-300, -300],
  ])
  assert.equal(ring.length, 5)
  assert.deepEqual(ring[0], ring.at(-1))
  assert.ok(contains(ring, [249, -249]))
  assert.deepEqual(
    clipRing([
      [0, 0],
      [1, 1],
      [2, 2],
      [0, 0],
    ]),
    [],
  )
  assert.deepEqual(
    clipRing([
      [1, 1],
      [2, 5],
      [2, 1],
      [3, 0],
    ]),
    [],
  )
})
test('offline sector is attributed, bounded and contains complete usable features', () => {
  assert.match(geo.source, /OpenStreetMap/)
  assert.match(geo.license, /odbl/i)
  assert.equal(new Set(geo.features.map((f) => f.id)).size, geo.features.length)
  assert.ok(sector.blocks.length >= 40)
  assert.ok(sector.roads.length >= 80)
  for (const q of sector.blocks) {
    assert.ok(q.height > 0)
    assert.deepEqual(q.path[0], q.path.at(-1))
    assert.ok(!contains(q.path, [0, 0]))
  }
  for (const q of [...sector.blocks, ...sector.roads, ...sector.plots]) {
    assert.ok(q.path.every((p) => p.every((a) => Math.abs(a) < 250.002)))
  }
  const names = streetNames(sector.roads)
  assert.ok(names.some((n) => n.name === 'Carrer Argenters'))
  assert.ok(names.some((n) => n.name === 'Carrer dels Traginers'))
  assert.ok(sector.roads.some((r) => r.cycle) && sector.roads.some((r) => r.crossing))
})
test('fictional building and machine are inside the open parcel, with a clear approach', () => {
  const lot = sector.plots.find((p) => p.kind === 'lot' && contains(p.path, [0, 0]))
  assert.ok(lot)
  for (const x of [-20, 20]) for (const z of [-11.6, 11.6]) assert.ok(contains(lot.path, toNorth([x, z])))
  for (const i of sector.items) {
    const [x, z] = toSite(i.at)
    assert.ok(Math.abs(x) > 19 || Math.abs(z) > 12)
    if (i.kind !== 'car') assert.ok(z < 14 || z > 34 || x < -12 || x > 23)
  }
  assert.deepEqual(sector.items, sectorFrom(raw).items)
})
test('map fits the entire sector in portrait and landscape, zoom keeps the pointer anchored', () => {
  const v = new Survey()
  for (const [w, h] of [
    [360, 780],
    [1366, 768],
    [844, 390],
  ])
    for (const t of [false, true]) {
      v.width = w
      v.height = h
      v.tilted = t
      v.home()
      const [x, y] = v.screen([-250, -250])
      assert.ok(x > 0 && y > 0)
      const pt = [35, -26],
        cursor = v.screen(pt)
      v.magnify(3, ...cursor)
      close(v.screen(pt), cursor)
      v.pan(18, -12)
      close(v.screen(pt), [cursor[0] + 18, cursor[1] - 12])
      v.magnify(200)
      assert.equal(v.zoom, 7)
      v.magnify(0.001)
      assert.equal(v.zoom, 1)
      close(v.screen([0, 0]), [w / 2, h / 2])
    }
})
test('orthographic camera exactly matches map labels and restores game atmosphere even on a rendering error', () => {
  const scene = new T.Scene(),
    sky = new T.Group(),
    perimeter = new T.Group()
  sky.name = 'sky'
  perimeter.name = 'perimeter'
  perimeter.visible = false
  scene.add(sky, perimeter)
  const fog = (scene.fog = new T.Fog(0xffffff))
  const bg = (scene.background = new T.Color(0x443355))
  const v = new Survey()
  v.width = 1302
  v.height = 720
  v.tilted = true
  v.magnify(2)
  v.pan(100, -30)
  const renderer = {
    render(s, cam) {
      assert.ok(!sky.visible && perimeter.visible)
      assert.equal(s.fog, null)
      cam.updateMatrixWorld()
      for (const p of [
        [-60, -55],
        [0, 0],
        [50, 19],
      ]) {
        const [x, z] = toSite(p),
          point = new T.Vector3(x, 0, z).project(cam)
        close([((point.x + 1) * v.width) / 2, ((1 - point.y) * v.height) / 2], v.screen(p))
      }
      throw new Error('test interruption')
    },
  }
  assert.throws(() => aerialView(renderer, scene)(v), /test interruption/)
  assert.ok(sky.visible && !perimeter.visible)
  assert.equal(scene.fog, fog)
  assert.equal(scene.background, bg)
})
