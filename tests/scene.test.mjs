import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { air } from '../src/view/air.ts'
import { layout, pieces } from '../src/view/layout.ts'
import { Mist } from '../src/view/mist.ts'
import { LEVELS } from '../src/view/quality.ts'

const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
globalThis.document = { createElement: () => ({ getContext: () => pen }) }
const { Cloth, Flags } = await import('../src/view/flags.ts')
const { person } = await import('../src/view/person.ts')
const { BalconiesView } = await import('../src/view/balconies.ts')
const { enamel, stone, lettering } = await import('../src/view/street-materials.ts')

test('wind moves only the loose cloth, with stable seams across frame rates and pauses', () => {
  const a = new Cloth(), b = new Cloth()
  const p = a.geometry.attributes.position, rest = p.array.slice()
  const columns = a.geometry.parameters.widthSegments + 1
  for (let i = 0; i < 90; i++) {
    a.advance(1 / 30)
    b.advance(1 / 60); b.advance(1 / 60)
  }
  assert.deepEqual(p.array, b.geometry.attributes.position.array)
  a.advance(90)
  assert.ok(Math.abs(p.getZ(columns - 1)) > 0.001)
  for (let i = 0; i < p.count; i++) {
    if (i % columns === 0) assert.deepEqual(p.array.slice(i * 3, i * 3 + 3), rest.slice(i * 3, i * 3 + 3))
    const v = new T.Vector3().fromBufferAttribute(p, i)
    for (const j of [i % columns ? i - 1 : -1, i - columns]) if (j >= 0) {
      const length = v.distanceTo(new T.Vector3().fromBufferAttribute(p, j))
      assert.ok(Math.abs(length - 0.145) < 0.023, String(length))
    }
    assert.ok(new T.Vector3().fromBufferAttribute(a.geometry.attributes.normal, i).length() > 0.99)
  }
})
test('flag instances stay bounded and stop simulating on low quality', () => {
  const flags = new Flags()
  flags.place(Array.from({ length: 60 }, (_, i) => ({ x: i * 3, z: 0, d: i })))
  flags.update(1 / 30, true)
  for (const m of flags.meshes) assert.ok(m.visible && m.count === 12)
  const versions = flags.meshes.map((m) => m.geometry.attributes.position.version)
  flags.update(1 / 30, false)
  assert.deepEqual(flags.meshes.map((m) => m.geometry.attributes.position.version), versions)
  assert.ok(flags.meshes.every((m) => !m.visible))
  flags.place([{ x: 0, z: 0, d: 180 }])
  assert.ok(flags.meshes.every((m) => !m.count))
})

const look = { top: 0x443399, legs: 0x111111, skin: 0x996644, hair: 0x222222 }
test('each vertex is bound, gestures lift the hand without sliding either boot', () => {
  const { mesh, stand } = person(look)
  assert.ok(mesh.isSkinnedMesh)
  assert.equal(mesh.skeleton.bones.length, 15)
  const { skinWeight, skinIndex } = mesh.geometry.attributes
  for (let i = 0; i < skinWeight.count; i++) {
    assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
    assert.ok(skinIndex.getX(i) < mesh.skeleton.bones.length)
  }
  const at = (name) => mesh.skeleton.getBoneByName(name).getWorldPosition(new T.Vector3())
  const feet = [at('LeftFoot'), at('RightFoot')]
  stand(0.5, 1, true, 1)
  assert.ok(at('RightHand').y > at('Head').y)
  assert.deepEqual([at('LeftFoot'), at('RightFoot')], feet)
})
test('the rider holds both grips while steering and leaning', () => {
  const { mesh, ride } = person(look, true)
  for (const angle of [-0.48, 0, 0.48]) for (const speed of [0, 12]) {
    ride(angle, speed, 1.4)
    for (const e of [-1, 1]) {
      const hand = mesh.skeleton.getBoneByName(e < 0 ? 'RightHand' : 'LeftHand')
      const grip = new T.Vector3(0.13, 1.01, e * 0.22).applyAxisAngle(new T.Vector3(0, 1, 0), angle)
      grip.add(new T.Vector3(-0.5, 0.125, 0))
      assert.ok(grip.distanceTo(hand.getWorldPosition(new T.Vector3())) < 0.002)
    }
  }
})

test('old and modern detailing respects closed walls, budgets and the actual storey height', () => {
  const blocks = Array.from({ length: 30 }, (_, seed) =>
    ({ ring: [[0, 0], [22, 0], [22, 19], [0, 19]], height: 24, base: 2, seed }))
  const open = (x) => x > 22
  for (const b of blocks) {
    const all = pieces(b, open), l = layout(b)
    assert.equal(all[l.modern ? 'lintel' : 'brise'].length, 0)
    assert.ok(all[l.modern ? 'brise' : 'lintel'].length)
    for (const p of [...all.lintel, ...all.brise, ...all.sign]) {
      assert.equal(p.x, 22)
      assert.ok(p.y > b.base && p.y < b.height - 0.5)
    }
  }
  const facades = new BalconiesView(blocks, open)
  air.airLamps.value = 0
  facades.update(20, 10, 65)
  const signs = facades.group.getObjectByName('sign')
  assert.ok(signs.count > 0 && signs.count <= signs.instanceMatrix.count)
  assert.notEqual(lettering.map, lettering.emissiveMap)
  assert.equal(lettering.emissiveIntensity, 0)
  air.airLamps.value = 1
  facades.update(20, 10, 65)
  assert.ok(lettering.emissiveIntensity > 2)
  air.airLamps.value = 0
  facades.update(20, 10, 0)
  assert.ok(facades.group.children.every((m) => m.count === 0))
  assert.equal(enamel.metalnessMap.colorSpace, T.NoColorSpace)
  assert.equal(stone.metalness, 0)
  for (const mat of [stone, enamel]) {
    assert.ok(mat.bumpMap && mat.roughnessMap && mat.bumpScale > 0)
    assert.ok(new Set(mat.bumpMap.image.data.filter((_, i) => i % 4 === 1)).size > 10)
  }
})

test('scattering requires a resolved scene, outdoor layers and a comparison shadow map', () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), sun = new T.DirectionalLight()
  scene.fog = new T.Fog(0x778899, 80, 600)
  const light = new T.SpotLight(), mist = new Mist(sun, light), depth = new T.DepthTexture(2, 2)
  assert.ok(!mist.prepare(scene, camera, depth, 10, 0))
  sun.shadow.map = new T.WebGLRenderTarget(2, 2, { depthTexture: new T.DepthTexture(2, 2) })
  sun.shadow.map.depthTexture.compareFunction = T.LessEqualCompare
  for (const q of LEVELS) {
    assert.equal(mist.prepare(scene, camera, depth, q.mist, 1), q.finish)
    if (q.finish) assert.equal(mist.uniforms.steps.value, q.mist)
  }
  camera.layers.set(1)
  assert.equal(mist.prepare(scene, camera, depth, 20, 0), false)
  assert.equal(mist.composite.mistOn.value, 0)
})
