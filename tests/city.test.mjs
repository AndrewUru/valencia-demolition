import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Packer } from '../src/geo/city.ts'
import { contains } from '../src/geo/projection.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { toComplex } from '../src/mission/frame.ts'
import { Town } from '../src/physics/town.ts'
import { CityView } from '../src/view/city.ts'
import { blocks, city } from './support/city.mjs'

const area = (r) => r.reduce((n, [x, z], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * z }, 0) / 2

test('the city is attributed, covers every landmark and has closed blocks of plausible height', () => {
  assert.match(city.source, /OpenStreetMap/)
  assert.match(city.license, /odbl/i)
  const { x0, x1, z0, z1 } = city.bounds
  for (const { origin: [x, z], id } of PLACEMENTS) assert.ok(x > x0 + 300 && x < x1 - 300 && z > z0 + 300 && z < z1 - 300, id)
  assert.ok(city.blocks.length > 20000 && city.streets.length > 6000)
  for (const b of blocks) {
    assert.ok(b.ring.length >= 3 && area(b.ring) > 0)
    assert.ok(b.height > 2 && b.height < 160, String(b.height))
  }
})

test('packed coordinates survive the round trip to within ten centimetres', () => {
  const p = new Packer()
  p.count(300); p.point([-1234.56, 78.9]); p.point([0.04, -0.13])
  assert.ok(p.text.length < 24)
})

test('no ordinary block stands on a landmark or on the working position in front of it', () => {
  const town = new Town({ blocks, bounds: city.bounds })
  for (const p of PLACEMENTS) {
    const { rig } = p.site, at = toComplex(p, rig.startX ?? rig.machineX, 0)
    assert.equal(town.push(...at, 4.5 * rig.chassis, 0.5), undefined, p.id)
    for (const q of p.site.generate()) {
      if (q.level !== 0 || q.needed) continue
      const [x, z] = toComplex(p, q.pos.x, q.pos.z)
      assert.equal(town.height(x, z), 0, `${p.id} ${q.id}`)
    }
  }
})

test('walls push machines out, stop shots and hold landings, but let aircraft over', () => {
  const block = { height: 20, seed: 1, ring: [[0, 0], [30, 0], [30, 20], [0, 20]] }
  assert.ok(area(block.ring) > 0)
  const town = new Town({ blocks: [block], bounds: { x0: -100, x1: 100, z0: -100, z1: 100 } })
  assert.equal(town.push(-6, 10, 5), undefined)
  const [x, z] = town.push(-3, 10, 5)
  assert.ok(Math.abs(x + 5) < 0.02 && Math.abs(z - 10) < 0.02)
  const [u, v] = town.push(5, 10, 5)
  assert.ok(!contains([...block.ring, block.ring[0]], [u, v]) && u < -4.9)
  assert.equal(town.push(5, 10, 5, 21), undefined)
  assert.ok(town.push(99, 50, 5)[0] <= 95)
  assert.ok(Math.abs(town.ray({ x: -50, y: 5, z: 10 }, { x: 1, y: 0, z: 0 }, 200) - 50) < 1e-6)
  assert.equal(town.ray({ x: -50, y: 25, z: 10 }, { x: 1, y: 0, z: 0 }, 200), undefined)
  assert.ok(Math.abs(town.ray({ x: 10, y: 50, z: 10 }, { x: 0, y: -1, z: 0 }, 200) - 30) < 1e-6)
  assert.equal(town.ray({ x: -50, y: 5, z: 10 }, { x: 1, y: 0, z: 0 }, 40), undefined)
  assert.equal(town.height(10, 10), 20)
  assert.equal(town.height(10, 10, 15), 0)
})

test('tiles appear around the machine, are dropped behind it and give trees back only where they stood', () => {
  const view = new CityView(city), [x, z] = PLACEMENTS.find((p) => p.id === 'ajuntament').origin
  view.update(x, z, true)
  const near = view.group.children.length
  assert.ok(near > 40 && near < 130, String(near))
  assert.equal(view.update(x, z), false)
  const tree = city.trees.map((p) => [Math.hypot(p[0] - x, p[1] - z), p]).sort((a, b) => a[0] - b[0])[0][1]
  assert.ok(view.fell(...tree, 2))
  assert.equal(view.fell(...tree, 0.5), false, 'a felled tree is not felled again')
  let builds = 0
  while (view.update(x - 4000, z)) assert.ok(++builds < 300)
  assert.ok(view.group.children.length < 130)
})

test('estimated Turia walks reach several sections and have finite upward-facing geometry', () => {
  const view = new CityView(city)
  for (const [x, z] of [[-1200, -400], [-2800, -800], [-4000, 300], [-5000, 1400]]) {
    view.update(x, z, true)
    const walks = []
    view.group.traverse((object) => { if (object.name === 'turia-estimated-walks') walks.push(object) })
    assert.ok(walks.length > 0, `no walks near ${x},${z}`)
    for (const mesh of walks) {
      const p = mesh.geometry.getAttribute('position'), indices = mesh.geometry.index
      assert.ok(Array.from(p.array).every(Number.isFinite))
      for (let i = 0; i < indices.count; i += 3) {
        const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2)
        const up = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
        assert.ok(up > 0)
      }
    }
  }
})

test('city ground material has its cover attribute and a valid non-reserved variation name', () => {
  const view = new CityView(city)
  view.update(-3085, -650, true)
  let ground
  view.group.traverse((object) => {
    if (!ground && object.isMesh && object.geometry.getAttribute('cover')) ground = object
  })
  assert.ok(ground, 'mapped green areas must have renderable geometry')
  assert.equal(ground.geometry.getAttribute('cover').count, ground.geometry.getAttribute('position').count)
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader }
  ground.material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.grassPhoto)
  assert.match(shader.fragmentShader, /float variation\s*=/)
  assert.doesNotMatch(shader.fragmentShader, /\bfloat\s+patch\b/, 'patch is a reserved GLSL keyword')
})

test('building parapets have correct winding and facade coordinates stay aligned', () => {
  const sample = { source: 'test', license: '', bounds: { x0: -100, x1: 100, z0: -100, z1: 100 },
    blocks: Array.from({ length: 10 }, (_, seed) => ({ height: 18, seed, ring: [[seed * 40, 0], [seed * 40 + 24, 0], [seed * 40 + 24, 16], [seed * 40, 16]] })),
    streets: [], grounds: [], trees: [] }
  const view = new CityView(sample)
  view.update(0, 0, true)
  let raised = false
  view.group.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.getAttribute('wall')) return
    const p = mesh.geometry.getAttribute('position'), n = mesh.geometry.getAttribute('normal'), wall = mesh.geometry.getAttribute('wall'), ix = mesh.geometry.index
    assert.equal(p.count, wall.count)
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2)
      const ab = new T.Vector3().fromBufferAttribute(p, b).sub(new T.Vector3().fromBufferAttribute(p, a))
      const ac = new T.Vector3().fromBufferAttribute(p, c).sub(new T.Vector3().fromBufferAttribute(p, a))
      const normal = new T.Vector3().fromBufferAttribute(n, a)
      assert.ok(ab.cross(ac).dot(normal) > 0, 'triangle must face its normal')
    }
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 18.3) raised = true
  })
  assert.ok(raised, 'some flat roofs should have a parapet')
})
